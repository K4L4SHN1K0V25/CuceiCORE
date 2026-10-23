/**
 * Proxy de Next.js (convención que sustituye a `middleware` desde Next 16).
 *
 * Se ejecuta en el servidor ANTES de renderizar cada ruta incluida en
 * `config.matcher`, y decide si la petición continúa o se redirige:
 *
 *  | Ruta solicitada          | Sin sesión           | Con sesión                       |
 *  |--------------------------|----------------------|----------------------------------|
 *  | "/" o "/login"           | "/" → "/login"       | → dashboard del rol principal    |
 *  | "/login?expirada=1"      | login                | borra la cookie y muestra login  |
 *  | Portal de un rol que SÍ  | → "/login?next=ruta" | continúa                         |
 *  |   tiene el usuario       |                      |                                  |
 *  | Portal de un rol que NO  | → "/login?next=ruta" | → dashboard del rol principal    |
 *  |   tiene el usuario       |                      |                                  |
 *
 * Es una verificación rápida ("optimista"): solo valida el JWT de la cookie,
 * sin consultar datos. La verificación definitiva se repite en el servidor
 * con `requireRole()` (ver `lib/auth/dal.ts`).
 */
import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session-token";
import { dashboardPathFor, requiredRoleForPath, ROUTES } from "@/lib/routes";

/**
 * Decide, antes de renderizar, si la petición continúa o se redirige: sin
 * sesión, las rutas protegidas van al login (con `?next=`); con sesión, el
 * login y los portales de otro rol van al dashboard del rol principal.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  /** Crea una respuesta de redirección a una ruta interna. */
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, request.url));

  // --- Sesión rechazada por la API (revocada): se borra la cookie y se muestra el login ---
  if (pathname === ROUTES.login && request.nextUrl.searchParams.has("expirada")) {
    const response = NextResponse.next();
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  // --- Rutas públicas: raíz y login ---
  if (pathname === ROUTES.home || pathname === ROUTES.login) {
    // Un usuario autenticado no necesita volver a iniciar sesión.
    if (session) return redirectTo(dashboardPathFor(session.roles[0]));
    // La raíz no tiene contenido propio: se envía al login.
    if (pathname === ROUTES.home) return redirectTo(ROUTES.login);
    return NextResponse.next();
  }

  // --- Rutas protegidas: portales de cada rol ---
  const requiredRole = requiredRoleForPath(pathname);
  if (requiredRole) {
    if (!session) {
      // Se guarda la ruta original en `next` para regresar tras iniciar sesión.
      const loginUrl = new URL(ROUTES.login, request.url);
      loginUrl.searchParams.set("next", pathname + search);
      return NextResponse.redirect(loginUrl);
    }
    if (!session.roles.includes(requiredRole)) {
      return redirectTo(dashboardPathFor(session.roles[0]));
    }
  }

  // Cualquier otra ruta (o un acceso permitido) continúa normalmente.
  return NextResponse.next();
}

/**
 * Rutas en las que se ejecuta el proxy. La expresión regular excluye los
 * recursos internos de Next.js (`_next/static`, `_next/image`) y cualquier
 * archivo con extensión (favicon.ico, imágenes de /public), que no requieren
 * autenticación y deben cargarse aun sin sesión.
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
