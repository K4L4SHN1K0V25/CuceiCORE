/**
 * Contenido de la página "Guía" de cada portal (alumno, profesor, administrativo).
 *
 * Tres bloques, de lo general a lo específico:
 *  1. Botón para volver a ver el recorrido guiado.
 *  2. "Cómo hacer lo más común": tareas numeradas paso a paso (`config/guide.ts`).
 *  3. "Qué hay en cada sección": el menú completo con su descripción y lo
 *     que se puede hacer en cada parte (`config/navigation.ts`).
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { StartTourButton } from "@/components/layout/guided-tour";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HOW_TO } from "@/config/guide";
import { NAVIGATION } from "@/config/navigation";
import { ROLE_LABELS, type Role } from "@/types/roles";

export function RoleGuide({ role }: { role: Role }) {
  // La propia Guía no se describe a sí misma en la lista de secciones.
  const sections = NAVIGATION[role]
    .flatMap((section) => section.items)
    .filter((item) => !item.href.endsWith("/guia"));

  return (
    <>
      <PageHeader
        title={`Guía del portal ${ROLE_LABELS[role].toLowerCase()}`}
        description="Todo lo que necesitas para empezar: un recorrido por la pantalla y las tareas más comunes, paso a paso."
      />

      <Card className="mb-8">
        <CardHeader>
          <CardTitle>¿Es tu primera vez?</CardTitle>
          <CardDescription>
            El recorrido guiado te muestra en la pantalla dónde está el menú, los avisos, la búsqueda y tu cuenta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StartTourButton />
        </CardContent>
      </Card>

      <h2 className="mb-3 font-heading text-xl font-semibold">Cómo hacer lo más común</h2>
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        {HOW_TO[role].map((task) => (
          <Card key={task.title}>
            <CardHeader>
              <CardTitle>{task.title}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {/* Pasos numerados en círculos: se sigue el orden sin perderse */}
              <ol className="flex flex-col gap-2.5">
                {task.steps.map((stepText, i) => (
                  <li key={stepText} className="flex gap-3 text-sm">
                    <span
                      aria-hidden
                      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                    >
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{stepText}</span>
                  </li>
                ))}
              </ol>
              <Link href={task.href} className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}>
                Ir ahora <ArrowRight />
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 font-heading text-xl font-semibold">Qué hay en cada sección</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {sections.map(({ href, title, description, help, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex h-full gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/60">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
                <span className="mt-2 block text-sm">{help.join(" · ")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
