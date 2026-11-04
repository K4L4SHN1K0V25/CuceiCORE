/**
 * "Aclaraciones" ("/alumno/tramites/aclaraciones"): la primera lista de
 * SIATCE de solicitudes varias como lista estilo Ajustes. Cada fila (ícono en
 * cuadro de color, descripción, opciones y plazo) abre el formulario del
 * trámite (`/alumno/tramites/nuevo?tipo=…`).
 */
import type { Metadata } from "next";

import { IconTile, Row, RowList } from "@/components/portal/ui/primitives";
import { INQUIRY_OPTIONS, INQUIRY_TYPES, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency } from "@/lib/format";
import { getRequestCatalog } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitudes varias y aclaraciones" };

/** Color del cuadro de cada trámite (se repite si hay más tipos que colores). */
const TONES = ["bg-[#6e4fc4]", "bg-[#1f5fad]", "bg-[#0e7c86]", "bg-[#b25e00]", "bg-[#b3261e]", "bg-slate-600"];

/** Lista de los trámites de aclaración disponibles. */
export default async function InquiriesPage() {
  await requireRole("alumno");
  const catalog = await getRequestCatalog();

  return (
    <>
      <p className="mb-4 text-[13px] text-muted-foreground">Elige el trámite y después una de sus opciones. Control Escolar te responde por escrito.</p>
      <section className="st-surface overflow-hidden py-1.5">
        <RowList>
          {INQUIRY_TYPES.filter((type) => catalog[type].isEnabled).map((type, i) => {
            const info = catalog[type];
            return (
              <Row
                key={type}
                href={`/alumno/tramites/nuevo?tipo=${type}`}
                leading={<IconTile icon={REQUEST_TYPES[type].icon} className={TONES[i % TONES.length]!} />}
                title={info.title}
                subtitle={
                  <>
                    {info.description}
                    <span className="mt-1 block text-xs text-foreground/75">{Object.values(INQUIRY_OPTIONS[type]).join(" · ")}</span>
                  </>
                }
                trailing={<span className="hidden text-[13px] text-muted-foreground sm:inline">{info.processingDays} días · {info.cost > 0 ? formatCurrency(info.cost) : "sin costo"}</span>}
                chevron
                className="py-3.5"
              />
            );
          })}
        </RowList>
      </section>
    </>
  );
}
