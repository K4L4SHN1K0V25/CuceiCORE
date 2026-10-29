/**
 * "Módulo de solicitudes varias y aclaraciones" ("/alumno/tramites/aclaraciones").
 *
 * La primera lista de SIATCE como tarjetas: cada una abre el formulario del
 * trámite (`/alumno/tramites/nuevo?tipo=…`), donde se elige la opción (la
 * segunda lista) y se escribe el mensaje. Son trámites sin costo.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { INQUIRY_OPTIONS, INQUIRY_TYPES, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitudes varias y aclaraciones" };

/** Tarjetas de los trámites disponibles para el estatus del alumno. */
export default async function InquiriesPage() {
  await requireRole("alumno");

  return (
    <>
      <Link href="/alumno/tramites" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Trámites
      </Link>
      <PageHeader
        title="Solicitudes varias y aclaraciones"
        description="Elige el tipo de trámite y después una de sus opciones. Control Escolar te responde por escrito."
      />

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {INQUIRY_TYPES.map((type) => {
          const info = REQUEST_TYPES[type];
          const Icon = info.icon;
          return (
            <Link
              key={type}
              href={`/alumno/tramites/nuevo?tipo=${type}`}
              className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardHeader>
                  <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <CardTitle>{info.title}</CardTitle>
                  <CardDescription>{info.description}</CardDescription>
                  <p className="mt-2 text-xs text-muted-foreground">{Object.values(INQUIRY_OPTIONS[type]).join(" · ")}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="size-3" aria-hidden /> Sin costo · {info.processingDays} días hábiles · {info.area}
                  </p>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
