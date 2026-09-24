/**
 * Layout del grupo de rutas `(auth)`.
 *
 * Los paréntesis hacen que "(auth)" NO forme parte de la URL: la página vive
 * en "/login". Este layout centra el contenido en pantalla completa sobre un
 * fondo con degradado, sin sidebar ni encabezado.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-primary/10 via-background to-background p-4">
      {children}
    </div>
  );
}
