import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Construction } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { siteConfig } from "@/config/site";
import { dashboardPathFor } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, ROLES } from "@/types/roles";

// Título de la pestaña; el layout raíz le agrega el sufijo " | CuceiCORE".
export const metadata: Metadata = { title: "Iniciar sesión" };

/**
 * Página de acceso ("/login"). Server Component sin estado.
 *
 * Renderiza una tarjeta centrada (el centrado lo aplica `(auth)/layout.tsx`)
 * con el logotipo, un aviso informativo y un enlace por cada rol definido en
 * `ROLES`. Cada enlace apunta a la ruta que devuelve `dashboardPathFor(role)`,
 * de modo que agregar un rol nuevo en `types/roles.ts` genera su botón
 * automáticamente.
 */
export default function LoginPage() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <BrandLogo className="mx-auto mb-2" />
        <CardTitle className="text-xl">Bienvenido</CardTitle>
        <CardDescription>{siteConfig.description}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {/* Aviso informativo con borde punteado para distinguirlo del contenido principal */}
        <div className="flex items-start gap-3 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          <Construction className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            El formulario de acceso (código de 9 dígitos y contraseña) se implementará en la{" "}
            <strong className="text-foreground">Fase 2</strong>.
          </p>
        </div>

        <Separator />

        {/* Un enlace con estilo de botón por cada rol; se generan iterando ROLES */}
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Vista previa de layouts (temporal)
          </p>
          {ROLES.map((role) => (
            <Link
              key={role}
              href={dashboardPathFor(role)}
              // `buttonVariants` aplica los estilos del Button a un <Link>, que
              // sigue siendo un enlace real con navegación del lado del cliente.
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "justify-between")}
            >
              Portal {ROLE_LABELS[role]}
              <ArrowRight />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
