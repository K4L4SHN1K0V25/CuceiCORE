/**
 * Nueva solicitud ("/alumno/tramites/nuevo?tipo=...") para solicitudes
 * varias, aclaraciones, altas y bajas.
 *
 * Lee el tipo desde `tipo`. Los documentos y la credencial tienen su propia
 * página (se redirige a ella); un tipo desconocido regresa a Mis solicitudes.
 * Prepara en el servidor las opciones que el formulario necesita (materias y
 * grupos para alta/baja) y las pasa al componente de cliente `RequestForm`.
 *
 * Diseño: para altas y bajas, un control segmentado (enlaces) para cambiar
 * entre las dos; el formulario en una superficie y, a la derecha, el resumen
 * del trámite (costo, tiempo de respuesta y quién lo atiende).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Clock, Wallet } from "lucide-react";

import { RequestForm } from "@/components/student/request-form";
import { newRequestHref, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAltaOptions, getBajaOptions, getRequestCatalog } from "@/services/student";
import type { ArticleType, DocumentType, RequestType } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nueva solicitud" };

interface PageProps {
  searchParams: Promise<{ tipo?: string }>;
}

/** Comprueba que el texto recibido sea un tipo de trámite conocido. */
function isRequestType(value: string | undefined): value is RequestType {
  return value !== undefined && value in REQUEST_TYPES;
}

/** Formulario del trámite elegido con su resumen. */
export default async function NewRequestPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { tipo } = await searchParams;
  if (!isRequestType(tipo)) redirect("/alumno/tramites");
  const category = REQUEST_TYPES[tipo].category;
  if (category === "documento" || category === "articulo" || tipo === "credencial") redirect(newRequestHref(tipo));

  const info = (await getRequestCatalog())[tipo];
  // Deshabilitado en el catálogo: no se ofrece (la API también lo rechaza).
  if (!info.isEnabled) redirect("/alumno/tramites");
  const isEnrollment = tipo === "alta-materia" || tipo === "baja-materia";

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
      {/* Altas y bajas: control segmentado para cambiar entre las dos */}
      {isEnrollment && (
        <nav aria-label="Tipo de movimiento" className="mb-4 inline-flex rounded-[10px] bg-foreground/[0.07] p-0.5">
          {(["alta-materia", "baja-materia"] as const).map((t) => (
            <Link
              key={t}
              href={`/alumno/tramites/nuevo?tipo=${t}`}
              aria-current={t === tipo ? "page" : undefined}
              className={cn(
                "flex h-8 items-center rounded-[8px] px-4 text-[13px] font-medium",
                t === tipo ? "bg-card text-foreground shadow-[0_1px_3px_rgb(15_27_51/14%)] dark:bg-[#2a3346]" : "text-foreground/70 hover:text-foreground",
              )}
            >
              {t === "alta-materia" ? "Alta de materia" : "Baja de materia"}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]">
        <section className="st-surface min-w-0 p-5 sm:p-6">
          <h2 className="text-[19px] font-semibold tracking-[-0.012em]">{info.title}</h2>
          <p className="mb-5 text-[13px] text-muted-foreground">{info.description}</p>
          <RequestForm type={tipo as Exclude<RequestType, DocumentType | ArticleType | "credencial">} altaOptions={altaOptions} bajaOptions={bajaOptions} />
        </section>

        {/* Resumen del trámite */}
        <aside className="st-surface st-rise flex flex-col gap-3 p-5 text-sm lg:sticky lg:top-20">
          <h2 className="text-[15px] font-semibold">Resumen</h2>
          <ul className="flex flex-col gap-2.5">
            <li className="flex items-center gap-2.5">
              <Wallet className="size-4 text-primary" aria-hidden />
              <span className="flex-1 text-muted-foreground">Costo</span>
              <strong>{info.cost > 0 ? formatCurrency(info.cost) : "Sin costo"}</strong>
            </li>
            <li className="flex items-center gap-2.5">
              <Clock className="size-4 text-primary" aria-hidden />
              <span className="flex-1 text-muted-foreground">Respuesta</span>
              <strong>{info.processingDays} días hábiles</strong>
            </li>
            <li className="flex items-center gap-2.5">
              <Building2 className="size-4 text-primary" aria-hidden />
              <span className="flex-1 text-muted-foreground">Atiende</span>
              <strong className="text-right">{info.area}</strong>
            </li>
          </ul>
          <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
            Sigue su estado y descarga el comprobante en “Mis solicitudes”. Puedes cancelarla mientras no esté en revisión.
          </p>
        </aside>
      </div>
    </>
  );
}
