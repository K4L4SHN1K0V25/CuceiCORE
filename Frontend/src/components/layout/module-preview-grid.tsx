/**
 * Cuadrícula de tarjetas con los módulos de un rol.
 *
 * Toma el menú del rol desde `config/navigation.ts`, lo aplana y descarta la
 * página "Inicio" (la raíz del rol, que es donde se muestra esta cuadrícula).
 * Cada módulo restante se pinta como una tarjeta clicable que enlaza a su ruta.
 */
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NAVIGATION } from "@/config/navigation";
import type { Role } from "@/types/roles";

interface ModulePreviewGridProps {
  role: Role;
  /** Número que se muestra en la insignia "Fase N" de cada tarjeta. */
  phase: number;
}

/** Renderiza una tarjeta por módulo en una rejilla de 1, 2 o 3 columnas según el ancho. */
export function ModulePreviewGrid({ role, phase }: ModulePreviewGridProps) {
  // Aplanamos las secciones en una sola lista y omitimos "Inicio": su ruta
  // tiene un solo segmento (p. ej. "/alumno"); las de los módulos tienen dos.
  const modules = NAVIGATION[role]
    .flatMap((section) => section.items)
    .filter((item) => item.href.split("/").filter(Boolean).length > 1);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {modules.map(({ title, href, icon: Icon }) => (
        // El <Link> envuelve toda la tarjeta para que el área completa sea clicable;
        // la clase `group` permite resaltar el borde de la tarjeta al pasar el cursor.
        <Link key={href} href={href} className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader>
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <CardTitle>{title}</CardTitle>
              <CardDescription>
                <Badge variant="outline">Fase {phase}</Badge>
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
