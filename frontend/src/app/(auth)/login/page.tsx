/**
 * Página de inicio de sesión ("/login").
 *
 * Server Component que prepara los datos del formulario (destino `?next=` y,
 * en modo demostración, las cuentas de prueba) y renderiza `LoginForm`, que
 * envía el código de 9 dígitos y la contraseña a la Server Action `login`.
 */
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import type { DemoAccount } from "@/components/auth/demo-accounts";
import { BrandLogo } from "@/components/layout/brand-logo";
import { MOCK_USERS } from "@/mocks/users";

// Título de la pestaña; el layout raíz le agrega el sufijo " | CuceiCORE".
export const metadata: Metadata = { title: "Iniciar sesión" };

/**
 * Indica si se muestra el panel de cuentas de prueba. Está activo salvo que
 * la variable de entorno `SHOW_DEMO_ACCOUNTS` valga "false". Se evalúa en el
 * servidor, por lo que puede cambiarse en Docker sin recompilar.
 */
function shouldShowDemoAccounts(): boolean {
  return process.env.SHOW_DEMO_ACCOUNTS !== "false";
}

interface LoginPageProps {
  /** Parámetros de la URL; en Next.js 16 llegan como una promesa. */
  searchParams: Promise<{ next?: string | string[] }>;
}

/**
 * Página de acceso ("/login"). Server Component.
 *
 * Lee el parámetro `?next=` (colocado por el proxy al interceptar una ruta
 * protegida) y, si el modo demostración está activo, extrae del mock los
 * datos de las cuentas de prueba. Ambos se pasan al formulario de cliente.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  // Si el parámetro se repite en la URL llega como arreglo; se toma el primero.
  const nextPath = Array.isArray(next) ? next[0] : next;

  // Solo se envían al cliente los campos necesarios para el panel de pruebas.
  // @backend local — panel de demostración con las cuentas simuladas; se apaga con SHOW_DEMO_ACCOUNTS=false.
  const demoAccounts: DemoAccount[] = shouldShowDemoAccounts()
    ? MOCK_USERS.map(({ code, password, name, roles }) => ({ code, password, name, roles }))
    : [];

  return (
    <div className="flex w-full max-w-sm flex-col gap-8">
      {/* En móviles el panel institucional está oculto, así que se muestra el logo aquí */}
      <BrandLogo showSubtitle className="lg:hidden" />

      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
        <p className="text-sm text-muted-foreground">
          Ingresa con tu código institucional de 9 dígitos y tu contraseña.
        </p>
      </div>

      <LoginForm next={nextPath} demoAccounts={demoAccounts} />

      {/* No existe registro de cuentas: las altas las gestiona la institución */}
      <p className="text-center text-xs text-muted-foreground">
        ¿Problemas para acceder? Acude a Control Escolar para restablecer tu contraseña.
      </p>
    </div>
  );
}
