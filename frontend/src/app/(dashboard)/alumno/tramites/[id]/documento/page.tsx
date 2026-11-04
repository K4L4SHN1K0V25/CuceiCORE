/**
 * Documento generado de una solicitud aprobada ("/alumno/tramites/[id]/documento").
 *
 * Rellena una plantilla de documento oficial (constancia o kardex) con los
 * datos del alumno; las secciones son las mismas del PDF que emite la API
 * (`backend/app/services/documents.py`). Según el tipo, incluye:
 *  - Constancia sin calificaciones: calendario vigente con sus fechas.
 *  - Constancia con calificaciones / kardex certificado: créditos, promedio e historial.
 *  - Constancia con horario: materias inscritas y sus sesiones.
 *  - Constancia de ficha técnica: créditos, promedio general y por calendario.
 *  - Constancia para beca: créditos, promedio general y del calendario anterior.
 * Las copias certificadas no tienen documento (se entregan en ventanilla).
 * Se imprime o guarda como PDF desde el navegador; el AppShell oculta su
 * navegación al imprimir (clases `print:hidden`).
 *
 * El "sello digital" es un hash SHA-256 del folio y el código del alumno: es
 * único por documento pero no tiene validez oficial.
 */
import { createHash } from "node:crypto";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";

import { PrintButton } from "@/components/shared/print-button";
import { buttonVariants } from "@/components/ui/button";
import { hasPrintableDocument } from "@/config/request-types";
import { siteConfig } from "@/config/site";
import { requireRole } from "@/lib/auth/dal";
import { formatLongDate, WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCalendarInfo, getKardexView, getRequestCatalog, getStudentClasses, getStudentProfile, getStudentRequest } from "@/services/student";

interface PageProps {
  params: Promise<{ id: string }>;
}

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Documento" };

/**
 * Plantilla del documento con los datos del alumno.
 *
 * @backend student.document
 */
export default async function RequestDocumentPage({ params }: PageProps) {
  const { id } = await params;
  const user = await requireRole("alumno");
  const request = await getStudentRequest(id);
  const details = request?.details;

  // Solo existe documento para constancias y kardex aprobados.
  if (!request || request.status !== "aprobada" || !details || !hasPrintableDocument(details.type) || !("purpose" in details)) {
    notFound();
  }

  const profile = await getStudentProfile();
  const kardex = await getKardexView();
  const approvedAt = request.history.findLast((e) => e.status === "aprobada")?.at ?? request.createdAt;
  const seal = createHash("sha256").update(`${request.id}:${user.code}`).digest("hex").toUpperCase();

  // Contenido según el tipo de documento.
  const kind = details.type;
  const title = (await getRequestCatalog())[kind].title;
  const showKardex = kind === "kardex-certificado" || kind === "constancia-calificaciones";
  const showCredits = showKardex || kind === "constancia-ficha";
  const showSchedule = kind === "constancia-horario";
  const classes = showSchedule ? await getStudentClasses() : [];
  const calendar = await getCalendarInfo();
  // Calendario inmediato anterior con calificaciones (constancia para beca).
  const previous = kardex.calendars.at(-1);
  /** "2026-08-17" → "17 de agosto de 2026" (mediodía para no cambiar de día por la zona horaria). */
  const day = (iso: string) => formatLongDate(new Date(`${iso}T12:00:00`)).replace(/^[^,]+, /, "");

  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/alumno/tramites/${request.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}>
          <ArrowLeft /> Volver a la solicitud
        </Link>
        <div className="flex gap-2">
          {/* PDF emitido al aprobar: no cambia aunque después cambien los datos del alumno */}
          {request.documentFileId && (
            <a href={`/api/archivos/${request.documentFileId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Download /> PDF oficial
            </a>
          )}
          <PrintButton />
        </div>
      </div>

      {/* Hoja del documento: fondo blanco y texto negro también en modo oscuro, como un papel real */}
      <article className="mx-auto max-w-3xl rounded-lg border bg-white p-8 text-sm leading-relaxed text-neutral-900 shadow-sm sm:p-12 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="mb-8 border-b-2 border-neutral-800 pb-4 text-center">
          <p className="text-lg font-bold tracking-wide">UNIVERSIDAD DE GUADALAJARA</p>
          <p>{siteConfig.institution}</p>
          <p className="text-xs text-neutral-600">Coordinación de Control Escolar</p>
        </header>

        <p className="mb-6 text-right">Guadalajara, Jalisco, a {formatLongDate(new Date(approvedAt))}</p>
        <h1 className="mb-6 text-center text-base font-bold uppercase">{title}</h1>

        <p className="mb-4">A QUIEN CORRESPONDA:</p>
        <p className="mb-4 text-justify">
          La Coordinación de Control Escolar del {siteConfig.institution} hace constar que{" "}
          <strong>{user.name.toUpperCase()}</strong>, con código <strong>{user.code}</strong>, es alumno(a) de la
          carrera de <strong>{profile?.career}</strong> ({profile?.careerKey}), con ingreso en el calendario{" "}
          {profile?.admissionCalendar}, y se encuentra inscrito(a) en el {profile?.currentSemester}.º semestre durante
          el calendario escolar <strong>{calendar.calendar}</strong>, con estatus <strong>{profile?.status}</strong>.
        </p>
        {kind === "constancia-estudios" && (
          <p className="mb-6 text-justify">
            El calendario escolar {calendar.calendar} inicia el <strong>{day(calendar.startsOn)}</strong> y termina el{" "}
            <strong>{day(calendar.endsOn)}</strong>.
          </p>
        )}
        {(showCredits || kind === "constancia-beca") && (
          <p className="mb-6 text-justify">
            Ha acreditado <strong>{kardex.approvedCredits}</strong> de {kardex.requiredCredits} créditos del plan de
            estudios, con un promedio general de <strong>{kardex.generalAverage?.toFixed(2)}</strong>
            {kind === "constancia-beca" && previous ? (
              <>
                {" "}y un promedio de <strong>{previous.average?.toFixed(2)}</strong> en el calendario inmediato anterior (
                {previous.calendar}).
              </>
            ) : (
              "."
            )}
          </p>
        )}

        {/* Promedio por calendario (ficha técnica) */}
        {kind === "constancia-ficha" && (
          <table className="mb-6 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-800 text-left">
                <th className="py-1">Calendario</th>
                <th className="text-right">Materias</th>
                <th className="text-right">Promedio</th>
              </tr>
            </thead>
            <tbody>
              {kardex.calendars.map(({ calendar: code, rows, average }) => (
                <tr key={code} className="border-b border-neutral-200">
                  <td className="py-1">{code}</td>
                  <td className="text-right">{rows.length}</td>
                  <td className="text-right">{average?.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Historial académico (constancia de calificaciones y kardex) */}
        {showKardex && (
          <table className="mb-6 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-800 text-left">
                <th className="py-1">Calendario</th>
                <th>Clave</th>
                <th>Materia</th>
                <th className="text-right">Créd.</th>
                <th className="text-right">Calif.</th>
              </tr>
            </thead>
            <tbody>
              {kardex.calendars.flatMap(({ calendar, rows }) =>
                rows.map(({ entry, course }) => (
                  <tr key={`${calendar}-${entry.courseKey}-${entry.type}`} className="border-b border-neutral-200">
                    <td className="py-1">{calendar}</td>
                    <td className="font-mono">{course.key}</td>
                    <td>
                      {course.name}
                      {entry.type === "extraordinario" && " (E)"}
                    </td>
                    <td className="text-right">{course.credits}</td>
                    <td className="text-right">{entry.grade}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        )}

        {/* Materias inscritas (constancia con horario) */}
        {showSchedule && (
          <table className="mb-6 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-800 text-left">
                <th className="py-1">NRC</th>
                <th>Materia</th>
                <th>Horario</th>
              </tr>
            </thead>
            <tbody>
              {classes.map(({ group, course }) => (
                <tr key={group.id} className="border-b border-neutral-200 align-top">
                  <td className="py-1 font-mono">{group.id}</td>
                  <td>{course.name}</td>
                  <td>
                    {group.sessions.map((s) => (
                      <span key={s.day} className="block">
                        {WEEKDAY_NAMES[s.day]} {s.start}–{s.end}, {s.room}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p className="mb-10">
          Se extiende la presente para <strong>{details.purpose.toLowerCase()}</strong>, a petición del interesado.
        </p>

        <div className="mb-10 text-center">
          <p className="mx-auto w-64 border-t border-neutral-800 pt-1">Coordinación de Control Escolar</p>
        </div>

        <footer className="border-t pt-3 text-[0.65rem] break-all text-neutral-600">
          <p>
            Folio: {request.id} · Sello digital: {seal}
          </p>
          <p className="mt-1 font-semibold">Documento generado por {siteConfig.name}, proyecto académico. Sin validez oficial.</p>
        </footer>
      </article>
    </>
  );
}
