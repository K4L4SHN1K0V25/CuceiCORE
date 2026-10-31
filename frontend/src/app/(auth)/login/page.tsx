/**
 * Página de inicio de sesión ("/login"), igual al mockup.
 *
 * Server Component que prepara el destino `?next=` y renderiza `LoginForm`,
 * que envía el código de 9 dígitos y la contraseña a la Server Action `login`.
 * El fondo marino, la marca y las noticias los pone el layout de `(auth)`.
 */
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";

// Título de la pestaña; el layout raíz le agrega el sufijo " | CuceiCORE".
export const metadata: Metadata = { title: "Iniciar sesión" };

interface LoginPageProps {
  /** Parámetros de la URL; en Next.js 16 llegan como una promesa. */
  searchParams: Promise<{ next?: string | string[] }>;
}

/**
 * Lee `?next=` (lo pone el proxy al interceptar una ruta protegida) y lo pasa
 * al formulario de cliente.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  // Si el parámetro se repite en la URL llega como arreglo; se toma el primero
  const nextPath = Array.isArray(next) ? next[0] : next;

  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-[30px] leading-tight font-bold tracking-[-0.022em]">Inicia sesión</h2>
        <p className="text-[15px] leading-[1.45] text-muted-foreground">Usa tu código de 9 dígitos y tu NIP.</p>
      </div>

      <LoginForm next={nextPath} />

      {/* No existe registro de cuentas: las altas las gestiona la institución */}
      <p className="text-xs leading-normal text-muted-foreground">
        Sin registro: tu cuenta la da de alta Control Escolar. Tras 5 intentos fallidos se bloquea temporalmente.
      </p>
    </>
  );
}
