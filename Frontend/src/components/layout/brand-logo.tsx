/**
 * Logotipo textual de CuceiCORE.
 *
 * Componente de servidor (sin estado) que se reutiliza en el sidebar, el
 * menú móvil y la pantalla de login.
 */
import { Cpu } from "lucide-react";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  /** Clases extra para ajustar tamaño o espaciado desde el padre. */
  className?: string;
  /** Si es `true`, muestra la carrera piloto bajo el nombre. */
  showSubtitle?: boolean;
}

/**
 * Ícono y nombre de la plataforma; con `showSubtitle` añade la carrera
 * piloto debajo del nombre.
 */
export function BrandLogo({ className, showSubtitle = false }: BrandLogoProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      {/* Ícono cuadrado con el color primario institucional */}
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Cpu className="size-5" aria-hidden />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="font-heading text-base font-semibold tracking-tight">
          {siteConfig.name}
        </span>
        {showSubtitle && (
          <span className="text-xs text-muted-foreground">{siteConfig.pilotProgram}</span>
        )}
      </span>
    </div>
  );
}
