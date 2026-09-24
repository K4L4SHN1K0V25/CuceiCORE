# CONTEXTO.md — Bitácora técnica de CuceiCORE

> **Propósito:** registro técnico de lo construido hasta ahora. `CLAUDE.md` contiene las reglas, el alcance y el roadmap; este archivo explica **cómo funciona el código por dentro** y **dónde nos quedamos**. Debe actualizarse al cerrar cada fase.

**Última actualización:** 2026-09-24

---

## 1. Estado actual

| Fase | Estado |
|---|---|
| Fase 1 — Inicialización y estructura base | ✅ Completada y aprobada (marcada en `CLAUDE.md`) |
| Fase 2 — Autenticación y ruteo por roles | 🟡 Implementada y probada por HTTP; **pendiente de visto bueno** (casillas sin marcar) |
| Fases 3 a 6 | ⏳ Sin iniciar |

**Dónde nos quedamos:**
- La Fase 2 está en revisión del usuario. Tras su visto bueno se marcan sus casillas en `CLAUDE.md` y se inicia la Fase 3 (dashboard de alumnos).
- **Aún no se ha hecho ningún commit** del trabajo de las Fases 1 y 2. El único commit del repositorio es `bda83e2 Inicio de estancias`.

**Pendientes y observaciones abiertas:**
- **Textos visibles que mencionan fases.** Están en la página 404 ("se desarrollará en una fase posterior") y en la insignia "Fase N" de las tarjetas de módulos (`ModulePreviewGrid`). Le pregunté al usuario si deben cambiarse por textos neutrales y aún no responde. Esas tarjetas se reemplazarán de todos modos al construir cada dashboard.
- **Falta prueba en navegador de la Fase 2.** Se probó por HTTP; falta confirmar en un navegador la parte interactiva: rellenar desde el panel de cuentas, mostrar/ocultar contraseña, botón "Cerrar sesión" y vista móvil.
- **Menú con rutas sin página.** Varios enlaces del menú lateral apuntan a rutas que aún no existen (p. ej. `/alumno/clases`) y muestran la página 404. Es intencional: se construirán en sus fases.

---

## 2. Estructura del proyecto

```
CuceiCORE/
├── CLAUDE.md               # Reglas, alcance y roadmap (NO es bitácora)
├── CONTEXTO.md             # Este archivo
├── docker-compose.yml      # Orquestación local (servicios frontend y frontend-dev)
├── .env.example            # Plantilla de variables de entorno para docker compose
├── .gitignore              # Ignora .env (secretos) en la raíz
├── backend/                # Vacía. El backend (FastAPI) está fuera del alcance actual
└── Frontend/               # Proyecto Next.js (todo el trabajo está aquí)
    ├── Dockerfile          # Build multi-etapa: deps → dev → builder → runner
    ├── .dockerignore
    ├── next.config.ts      # output: "standalone" (imagen Docker ligera)
    ├── components.json     # Configuración del CLI de shadcn/ui
    ├── eslint.config.mjs / postcss.config.mjs / tsconfig.json
    ├── AGENTS.md, CLAUDE.md  # Generados por Next 16 (avisos para agentes de IA). No borrar: se regeneran
    ├── README.md           # Resumen: comandos, cuentas de prueba, estructura
    ├── public/             # Estáticos (solo .gitkeep por ahora)
    └── src/
        ├── proxy.ts        # Protección de rutas antes de renderizar (ex-"middleware")
        ├── app/            # Rutas (App Router)
        ├── components/     # Componentes React
        ├── config/         # Configuración del sitio y menús por rol
        ├── lib/            # Lógica: rutas, utilidades, autenticación
        ├── mocks/          # Datos simulados
        └── types/          # Tipos de dominio
```

> **¿Por qué la carpeta se llama `Frontend/` con mayúscula?** Ya existía en el repo. Como npm no permite mayúsculas en el nombre del paquete, el paquete se llama `cuceicore-frontend` y el proyecto se generó en otra carpeta antes de moverlo.

### 2.1 Rutas (`src/app/`)

Los paréntesis `(auth)` y `(dashboard)` son **route groups**: organizan carpetas y permiten layouts distintos **sin aparecer en la URL**.

| Archivo | URL | Descripción |
|---|---|---|
| `app/layout.tsx` | todas | Layout raíz: `lang="es"`, fuentes Geist (`--font-sans`) y Geist Mono, metadatos con plantilla `"%s \| CuceiCORE"` y `<Providers>`. |
| `app/page.tsx` | `/` | Respaldo: `redirect("/login")`. En la práctica, el proxy intercepta `/` antes de llegar aquí. |
| `app/not-found.tsx` | cualquier ruta inexistente | Página 404 con enlace a `/login`. |
| `app/globals.css` | — | Tailwind v4, tokens de color (claro/oscuro) y azul institucional. |
| `app/(auth)/layout.tsx` | `/login` | Dos columnas: panel institucional azul (solo `lg+`) y columna del formulario. |
| `app/(auth)/login/page.tsx` | `/login` | Server Component: lee `?next=`, arma la lista de cuentas de prueba y renderiza `<LoginForm>`. |
| `app/(dashboard)/{alumno,profesor,admin}/layout.tsx` | `/alumno/*`, `/profesor/*`, `/admin/*` | `async`: llama a `requireRole(rol)` y envuelve con `<AppShell role user>`. |
| `app/(dashboard)/{alumno,profesor,admin}/page.tsx` | `/alumno`, `/profesor`, `/admin` | Página de inicio de cada portal: `PageHeader` + `ModulePreviewGrid`. |

### 2.2 Componentes (`src/components/`)

| Archivo | Tipo | Función |
|---|---|---|
| `providers.tsx` | Cliente | `ThemeProvider` (next-themes, `attribute="class"`, claro por defecto), `TooltipProvider` y `<Toaster>` (sonner, arriba a la derecha). |
| `layout/app-shell.tsx` | Servidor | Estructura de los dashboards: sidebar fijo (`lg+`), encabezado fijo (menú móvil, insignia "Portal X", cambio de tema, menú de usuario) y `<main>` con `max-w-6xl`. Props: `role`, `user`, `children`. |
| `layout/sidebar-nav.tsx` | Cliente | Pinta `NAVIGATION[role]`. Usa `usePathname()` para resaltar el enlace activo: la raíz del rol solo con coincidencia exacta, los módulos también con subrutas. Recibe `role` (no los ítems) porque los íconos son funciones y no pueden pasar de un Server Component a uno de cliente. |
| `layout/mobile-nav.tsx` | Cliente | Botón hamburguesa (`< lg`) que abre un `Sheet` lateral con `SidebarNav`. El estado `open` se cierra con `onNavigate`. |
| `layout/user-menu.tsx` | Cliente | Avatar con iniciales. El menú muestra nombre, código, correo y área; "Cambiar de portal" (solo si hay más de un rol) y "Cerrar sesión" (llama a la Server Action `logout` dentro de `useTransition`). |
| `layout/theme-toggle.tsx` | Cliente | Alterna claro/oscuro con `resolvedTheme`. Ambos íconos existen en el DOM y el CSS (`dark:`) decide cuál se ve, para evitar parpadeo al hidratar. |
| `layout/brand-logo.tsx` | Servidor | Ícono `Cpu` + "CuceiCORE". Con `showSubtitle` muestra "Ingeniería en Computación". |
| `layout/page-header.tsx` | Servidor | `<h1>`, descripción y acciones opcionales a la derecha. |
| `layout/module-preview-grid.tsx` | Servidor | Tarjetas enlazadas con los módulos del rol: aplana `NAVIGATION[role]` y descarta "Inicio" (ruta de un solo segmento). Contenido temporal de las páginas de inicio. |
| `auth/login-form.tsx` | Cliente | Formulario de acceso con `useActionState(login)`. Ver §4.3. |
| `auth/demo-accounts.tsx` | Cliente | `<details>` plegable con las cuentas de prueba; al pulsar una se llama `onSelect` y se rellena el formulario. |
| `ui/*` | Mixto | Componentes de shadcn/ui: `alert`, `avatar`, `badge`, `button`, `card`, `dropdown-menu`, `input`, `label`, `separator`, `sheet`, `sonner`, `tooltip`. Comentados en español. |

### 2.3 Configuración, lógica, mocks y tipos

| Archivo | Contenido |
|---|---|
| `config/site.ts` | `siteConfig`: nombre, descripción, institución y carrera piloto. |
| `config/navigation.ts` | `NAVIGATION: Record<Role, NavSection[]>`: menú lateral de cada rol (título, `href`, ícono Lucide). Fuente única del menú y de las tarjetas de inicio. |
| `lib/routes.ts` | `ROUTES`, `dashboardPathFor(role)`, `requiredRoleForPath(pathname)` y `resolvePostLoginPath(next, roles)`. Sin dependencias de servidor ni de cliente: lo usan el proxy y los componentes. |
| `lib/utils.ts` | `cn()` (reexporta el paquete `cn`) y `getInitials(name)`. |
| `lib/auth/session-token.ts` | Firma y verificación del JWT con `jose`. Constantes `SESSION_COOKIE` y `SESSION_DURATION_SECONDS`. No importa `next/headers` para que el proxy pueda usarlo. |
| `lib/auth/session.ts` | `server-only`. `createSession`, `readSession` y `deleteSession` sobre la cookie mediante `cookies()`. |
| `lib/auth/dal.ts` | `server-only`. `getCurrentUser()` (memorizado con `cache`) y `requireRole(role)`. |
| `lib/auth/actions.ts` | `"use server"`. Server Actions `login` y `logout`. |
| `mocks/users.ts` | `server-only`. `MOCK_USERS`, `findUserByCredentials` y `findUserByCode`. |
| `types/roles.ts` | `Role = "alumno" \| "profesor" \| "admin"`, `ROLES` y `ROLE_LABELS`. El valor del rol coincide con el primer segmento de su URL. |
| `types/user.ts` | `User` (DTO público, sin contraseña): `code`, `name`, `email`, `roles`, `department`. |

---

## 3. Decisiones técnicas

### 3.1 Dependencias

| Paquete | Versión | Por qué |
|---|---|---|
| `next` | 16.3.6 | Stack definido en `CLAUDE.md`. Se usa App Router + Turbopack. **Next 16 tiene cambios importantes** frente a versiones anteriores; consultar `Frontend/node_modules/next/dist/docs/` antes de usar APIs. |
| `react` / `react-dom` | 19.2.8 | Requerido por Next 16. Se usan `useActionState` y `useTransition`. |
| `typescript` | 5.9.3 | Tipado estricto. |
| `tailwindcss` + `@tailwindcss/postcss` | 4.3.3 | Estilos. En v4 la configuración vive en `globals.css` (`@theme`); no hay `tailwind.config.js`. |
| `shadcn` (CLI + CSS base) | 4.21.0 | Componentes copiados al repo (`src/components/ui`), editables. Estilo `base-nova` y color base `neutral`. |
| `@base-ui/react` | 1.8.0 | Primitivas accesibles que usa esta versión de shadcn (en lugar de Radix). **Importante:** se usa la prop `render={<Componente />}` en lugar de `asChild`. |
| `cn` | 0.4.0 | Paquete oficial de shadcn: reemplazo de `clsx` + `tailwind-merge`. Se verificó su origen (`github.com/shadcn-ui/cn`). |
| `class-variance-authority` | 0.7.1 | Variantes de componentes (`buttonVariants`, `badgeVariants`, `alertVariants`). |
| `lucide-react` | 1.48.0 | Íconos. |
| `next-themes` | 0.4.6 | Tema claro/oscuro con clase `.dark` en `<html>`, persistido en localStorage. |
| `sonner` | 2.0.8 | Notificaciones (toasts). Montado y listo; aún no se usa. Se usará para confirmar acciones simuladas. |
| `tw-animate-css` | 1.4.0 | Animaciones de entrada/salida de menús y paneles. |
| `jose` | 6.2.12 | Firma y verificación de JWT (HS256) con Web Crypto; funciona en el proxy y en el servidor. |
| `zod` | 4.6.5 | Validación en el servidor del formulario de login (`z.flattenError` para errores por campo). |
| `server-only` | 0.0.1 | Hace fallar el build si un Client Component importa módulos con secretos (mock de usuarios, sesión, DAL). |

### 3.2 Decisiones de arquitectura

- **Route groups por contexto** (`(auth)` y `(dashboard)`): cada grupo tiene su propio layout sin afectar las URLs.
- **Un layout por rol** en lugar de un `[role]` dinámico. Cada portal es independiente, verifica su propio rol y en fases futuras tendrá páginas distintas.
- **Navegación declarativa** en `config/navigation.ts`: agregar un módulo = agregar una entrada.
- **Sesión sin estado (JWT en cookie):** no hay backend ni base de datos, así que el token lleva lo mínimo (`sub` = código, `roles`). Los datos del usuario se reconstruyen desde el mock con `findUserByCode`.
- **Doble verificación de acceso** (recomendación oficial de Next.js): el proxy es rápido y optimista; `requireRole()` en cada layout es la verificación definitiva.
- **Server Actions para login/logout** en lugar de Route Handlers. Funcionan incluso sin JavaScript (progressive enhancement) y Next.js verifica el origen de la petición.
- **Latencia simulada** (`SIMULATED_LATENCY_MS = 600`) en `login` para imitar un servidor real y mostrar el estado de carga.
- **Paleta:** base neutral de shadcn con `--primary` azul institucional (`oklch(0.45 0.16 258)` en claro, `oklch(0.68 0.15 258)` en oscuro).
- **Docker con `output: "standalone"`:** la imagen final solo contiene `server.js` + dependencias trazadas (~300 MB) y corre con usuario sin privilegios (`nextjs`, uid 1001).

### 3.3 Convenciones de código

- **Todo el código está comentado en español** (regla de `CLAUDE.md`): encabezado de archivo, JSDoc en funciones/componentes exportados y comentarios en la lógica no evidente.
- **Los comentarios describen el funcionamiento actual**, no planes futuros ni fases (petición explícita del usuario).
- **Imports con alias `@/`** (→ `src/`), agrupados: externos primero, luego internos.
- **Componentes de servidor por defecto**; `"use client"` solo cuando hay estado, eventos o hooks del navegador.

---

## 4. Lógica implementada

### 4.1 Mock de usuarios (`src/mocks/users.ts`)

`MockUserRecord` = `User` + `password` (texto plano; es un mock). El primer rol del arreglo `roles` es el **rol principal**: a su dashboard se envía al usuario al iniciar sesión.

| Código | Contraseña | Nombre | Roles | Correo | Área |
|---|---|---|---|---|---|
| 219345678 | Alumno2024 | Ana Sofía Ramírez Torres | alumno | cuceicore.ana.ramirez@gmail.com | Ingeniería en Computación |
| 220456789 | Alumno2024 | Diego Hernández Castillo | alumno | cuceicore.diego.hernandez@gmail.com | Ingeniería en Computación |
| 208765432 | Profesor2024 | Dra. María Elena Vázquez Ruiz | profesor | cuceicore.maria.vazquez@gmail.com | Depto. de Ciencias Computacionales |
| 205123456 | Mixto2024 | Mtro. Jorge Luis Navarro Pérez | **profesor, admin** | cuceicore.jorge.navarro@gmail.com | Coordinación de Ing. en Computación |
| 201987654 | Admin2024 | Lic. Laura Patricia Gómez Silva | admin | cuceicore.laura.gomez@gmail.com | Control Escolar |

- `findUserByCredentials(code, password)` → `User | null`.
- `findUserByCode(code)` → `User | null`.
- `toPublicUser` copia los campos **uno por uno** para que un campo sensible nuevo no se exponga por accidente.

### 4.2 Sesión (JWT en cookie)

- **Cookie:** `cuceicore_session`, con `httpOnly`, `sameSite: "lax"`, `path: "/"` y `maxAge` de 8 h.
  - `secure` solo se activa en producción y si `SESSION_COOKIE_SECURE !== "false"`. Docker lo pone en `false` porque se sirve por http://localhost.
- **Token:** HS256 con claims `sub` (código), `roles`, `iat` y `exp` (8 h).
- **Clave:** `SESSION_SECRET`. Si falta:
  - En desarrollo se usa una clave de respaldo.
  - En producción se lanza un error.
  - Se lee de forma diferida, así que `next build` no la necesita.
- **Verificación:** `verifySessionToken` valida firma y expiración, y además la forma del contenido (`sub` presente y `roles` como arreglo no vacío de roles conocidos). Nunca lanza excepciones: devuelve `null`.

### 4.3 Flujo de inicio de sesión

1. `/login` (Server Component) lee `?next=`. Si `SHOW_DEMO_ACCOUNTS !== "false"`, pasa a `LoginForm` las cuentas de prueba (código, contraseña, nombre y roles).
2. `LoginForm` (cliente):
   - Los campos son controlados.
   - El código solo acepta dígitos (máximo 9) y muestra un contador "n/9 dígitos".
   - La contraseña tiene un botón para mostrar/ocultar.
   - `next` viaja en un `<input type="hidden">`.
   - Mientras `isPending` es verdadero, el botón se deshabilita y muestra "Verificando…".
3. Server Action `login(prevState, formData)`:
   1. Valida con Zod: `code` debe cumplir `^\d{9}$` y `password` no puede estar vacía. Si falla → devuelve `{ fieldErrors, code }`.
   2. Espera 600 ms y ejecuta `findUserByCredentials`. Si no hay coincidencia → devuelve `{ error: "Código o contraseña incorrectos.", code }` (mensaje genérico).
   3. Ejecuta `createSession({ code, roles })` y luego `redirect(resolvePostLoginPath(next, roles))`.
4. `resolvePostLoginPath` acepta `next` solo si:
   - empieza con una sola `/` (se rechazan `//` y `/\`);
   - pertenece a un portal;
   - el usuario tiene el rol de ese portal.

   Si no cumple, envía al dashboard del rol principal. Así se evitan redirecciones abiertas.
5. **Logout:** `UserMenu` → `startTransition(() => logout())` → `deleteSession()` → `redirect("/login")`.

### 4.4 Protección de rutas

**Capa 1 — `src/proxy.ts`** (se ejecuta antes de renderizar; el `matcher` excluye `_next/static`, `_next/image` y archivos con extensión):

| Ruta | Sin sesión | Con sesión |
|---|---|---|
| `/` | → `/login` | → dashboard del rol principal |
| `/login` | continúa | → dashboard del rol principal |
| Portal de un rol que el usuario **tiene** | → `/login?next=<ruta>` | continúa |
| Portal de un rol que el usuario **no tiene** | → `/login?next=<ruta>` | → dashboard del rol principal |
| Otra ruta | continúa (termina en 404 si no existe) | continúa |

`requiredRoleForPath` identifica el portal por prefijo exacto: `"/admin"` o `"/admin/…"` (no `"/administracion"`).

**Capa 2 — `requireRole(role)`** en cada `(dashboard)/<rol>/layout.tsx`:
- Sin sesión → `/login`.
- Sin el rol → dashboard propio.
- Si pasa, devuelve el `User` que usa `AppShell`.
- `getCurrentUser` está envuelto en `cache()` de React, así que la cookie se verifica una sola vez por renderizado.

**Roles mixtos:** el profesor-administrativo inicia en `/profesor` (rol principal) y puede ir a `/admin` desde "Cambiar de portal" en el menú de usuario. Ambas capas lo permiten porque su token incluye los dos roles.

### 4.5 Variables de entorno

| Variable | Dónde se usa | Valor en Docker |
|---|---|---|
| `SESSION_SECRET` | `session-token.ts` | `${SESSION_SECRET:-cuceicore-docker-local-secret-cambiar}` |
| `SESSION_COOKIE_SECURE` | `session.ts` | `false` (solo en el servicio de producción) |
| `SHOW_DEMO_ACCOUNTS` | `login/page.tsx` | `${SHOW_DEMO_ACCOUNTS:-true}` |

Se pueden sobrescribir con un `.env` en la raíz del repo (plantilla: `.env.example`; `.env` está en `.gitignore`). Todas se leen en tiempo de ejecución, así que no requieren recompilar la imagen.

### 4.6 Nivel de seguridad (alcance: frontend mock)

**Cubierto:**
- Rutas protegidas por rol, con doble verificación.
- Token firmado; uno alterado se rechaza.
- Validación en el servidor.
- Mensaje de error genérico.
- Protección contra redirecciones abiertas.
- Contraseñas fuera del bundle del cliente (`server-only`).
- Cookie `httpOnly` y `SameSite=lax`.

**No cubierto (tarea del backend y de producción):**
- Hash de contraseñas.
- Límite de intentos de login.
- Revocación de tokens: un token copiado sigue siendo válido hasta 8 h después del logout.
- HTTPS y cookie `Secure`.
- Secreto real.
- Apagar el panel de cuentas de prueba.

---

## 5. Comandos clave

Todos los comandos de Docker se ejecutan **desde la raíz del repositorio**. La app queda en **http://localhost:3000**.

```bash
# Producción (imagen standalone) — modo por defecto
docker compose up --build -d
docker compose logs -f frontend
docker compose down

# Desarrollo con hot reload (monta ./Frontend como volumen; usa polling por Windows)
# Detener primero producción: ambos usan el puerto 3000
docker compose down
docker compose --profile dev up --build frontend-dev
```

Sin Docker (desde `Frontend/`, requiere Node ≥ 20.9):

```bash
npm install
npm run dev           # desarrollo en http://localhost:3000
npm run build         # build de producción (también genera .next/standalone)
npm run lint          # ESLint
npx tsc --noEmit      # verificación de tipos
npx shadcn@latest add <componente>   # agregar componentes de shadcn/ui (comentarlos después)
```

**Servicios de `docker-compose.yml`:**

| Servicio | Etapa del Dockerfile | Imagen | Uso |
|---|---|---|---|
| `frontend` | `runner` | `cuceicore-frontend:latest` | Producción, `node server.js` como usuario `nextjs`. `restart: unless-stopped`. |
| `frontend-dev` | `dev` (perfil `dev`) | `cuceicore-frontend:dev` | `next dev`. Volúmenes anónimos para `node_modules` y `.next`. `WATCHPACK_POLLING=true`. |

**Verificación realizada al cerrar la Fase 2:**
- Lint, tipos y build sin errores.
- Prueba E2E por HTTP contra el contenedor, enviando el formulario sin JavaScript:
  - las 5 reglas de acceso con las 4 cuentas representativas;
  - error de credenciales;
  - error de formato del código;
  - `next` válido, de otro rol y externo;
  - cookie alterada.

---

## 6. Próximos pasos (según `CLAUDE.md`)

1. Recibir el visto bueno de la Fase 2 → marcar sus casillas en `CLAUDE.md`.
2. **Fase 3 — Dashboard de alumnos:**
   - navegación;
   - información académica (horario, créditos, promedios, malla curricular);
   - LMS (clases, tareas, entregas);
   - trámites (constancias, kardex).

   Requiere nuevos mocks (materias, tareas, kardex, solicitudes) y un estado simulado de entregas/solicitudes.
3. Al cerrar cada fase: reconstruir Docker, dar comandos de prueba y **actualizar este archivo**.
