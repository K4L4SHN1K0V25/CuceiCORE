/**
 * Nueva solicitud de trámite ("/alumno/tramites/nuevo?tipo=...") para
 * solicitudes varias, aclaraciones, altas y bajas.
 *
 * Lee el tipo desde el parámetro `tipo`. Los documentos y la credencial
 * tienen su propia página (se redirige a ella); un tipo desconocido regresa
 * al menú de trámites. Prepara en el servidor las opciones que el formulario necesita
 * (materias y grupos para alta/baja) y las pasa como datos serializables al
 * componente de cliente `RequestForm`.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Clock, Wallet } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { RequestForm } from "@/components/student/request-form";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { newRequestHref, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAltaOptions, getBajaOptions } from "@/services/student";
import type { DocumentType, RequestType } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nueva solicitud" };

interface PageProps {
  searchParams: Promise<{ tipo?: string }>;
}

/** Comprueba que el texto recibido sea un tipo de trámite conocido. */
function isRequestType(value: string | undefined): value is RequestType {
  return value !== undefined && value in REQUEST_TYPES;
}

/** Formulario del trámite elegido con un resumen de costo y tiempo de respuesta. */
export default async function NewRequestPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { tipo } = await searchParams;
  if (!isRequestType(tipo)) redirect("/alumno/tramites");
  const category = REQUEST_TYPES[tipo].category;
  if (category === "documento" || tipo === "credencial") redirect(newRequestHref(tipo));

  const info = REQUEST_TYPES[tipo];

  // Solo se calculan las opciones que el tipo elegido necesita.
  const altaOptions =
    tipo === "alta-materia"
      ? (await getAltaOptions()).map(({ course, groups }) => ({
          key: course.key,
          name: course.name,
          credits: course.credits,
          groups: groups.map(({ id, section, professorName, sessions, seats, conflict }) => ({
            id, section, professorName, sessions, seats, conflict,
          })),
        }))
      : [];
  const bajaOptions =
    tipo === "baja-materia"
      ? (await getBajaOptions()).map(({ group, course }) => ({
          groupId: group.id,
          courseKey: course.key,
          courseName: course.name,
          section: group.section,
        }))
      : [];

  return (
    <>
      <Link href="/alumno/tramites" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Trámites
      </Link>
      <PageHeader title={`Solicitar: ${info.title}`} description={info.description} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent>
            <RequestForm type={tipo as Exclude<RequestType, DocumentType | "credencial">} altaOptions={altaOptions} bajaOptions={bajaOptions} />
          </CardContent>
        </Card>

        {/* Resumen del trámite */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <p className="flex items-center gap-2">
              <Wallet className="size-4 text-muted-foreground" aria-hidden />
              Costo: <strong>{info.cost > 0 ? formatCurrency(info.cost) : "Sin costo"}</strong>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="size-4 text-muted-foreground" aria-hidden />
              Respuesta estimada: <strong>{info.processingDays} días hábiles</strong>
            </p>
            <p className="text-xs text-muted-foreground">
              {info.area} revisará tu solicitud. Podrás seguir su estado y descargar el comprobante en “Mis trámites”, y
              cancelarla mientras no esté en revisión.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
