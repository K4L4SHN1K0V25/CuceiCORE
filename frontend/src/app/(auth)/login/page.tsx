/**
 * Página de inicio de sesión ("/login").
 *
 * Server Component que prepara el destino `?next=` y renderiza `LoginForm`, que
 * envía el código de 9 dígitos y la contraseña a la Server Action `login`.
 */
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import { BrandLogo } from "@/components/layout/brand-logo";

// Título de la pestaña; el layout raíz le agrega el sufijo " | CuceiCORE".
export const metadata: Metadata = { title: "Iniciar sesión" };

interface LoginPageProps {
  /** Parámetros de la URL; en Next.js 16 llegan como una promesa. */
  searchParams: Promise<{ next?: string | string[] }>;
}

/**
 * Página de acceso ("/login"). Server Component.
 *
 * Lee el parámetro `?next=` (colocado por el proxy al interceptar una ruta
 * protegida) y lo pasa al formulario de cliente.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  // Si el parámetro se repite en la URL llega como arreglo; se toma el primero.
  const nextPath = Array.isArray(next) ? next[0] : next;


  return (
    <div className="flex w-full max-w-sm flex-col gap-8">
      {/* En móviles el panel institucional va debajo y sin logo, así que el logo se muestra aquí */}
      <BrandLogo showSubtitle className="lg:hidden" />

      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
        <p className="text-sm text-muted-foreground">
          Ingresa con tu código institucional de 9 dígitos y tu contraseña.
        </p>
      </div>

      <LoginForm next={nextPath} />

      {/* No existe registro de cuentas: las altas las gestiona la institución */}
      <p className="text-center text-xs text-muted-foreground">
        ¿Problemas para acceder? Acude a Control Escolar para restablecer tu contraseña.
      </p>
    </div>
  );
}
