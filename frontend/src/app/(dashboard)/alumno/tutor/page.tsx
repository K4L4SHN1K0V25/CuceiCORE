/**
 * "Mi tutor" ("/alumno/tutor"): el "Interactúa con tu tutor" de SIATCE con
 * diseño de la app Mensajes:
 *  - Tarjeta de contacto del tutor (avatar grande, nombre y correo).
 *  - Formulario para escribirle (se registra como caso de tutorías que
 *    atiende el personal en Problemáticas).
 *  - Conversaciones como hilos de burbujas: el mensaje del alumno a la
 *    derecha en el color primario, las respuestas a la izquierda en gris y,
 *    si se resolvió, la nota final.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessagesSquare, UserRound } from "lucide-react";

import { TutorMessageForm } from "@/components/student/tutor-message-form";
import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { CASE_STATUS } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { getInitials } from "@/lib/utils";
import { getTutorView } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mi tutor" };

/** Tutor, formulario y conversaciones. */
export default async function TutorPage() {
  await requireRole("alumno");
  const { tutor, topics, messages } = await getTutorView();

  return (
    <>
      <LargeTitle eyebrow="Integración, permanencia y egreso de la carrera" title="Mi tutor" />

      <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
        <div className="st-stagger flex flex-col gap-5 lg:sticky lg:top-20">
          {/* --- Tarjeta de contacto --- */}
          <section className="st-surface flex flex-col items-center gap-1 px-5 py-6 text-center">
            <span aria-hidden className="mb-2 flex size-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#e3b23c] to-[#c48f1d] text-2xl font-semibold text-[#2b1f04]">
              {tutor ? getInitials(tutor.name.replace(/^(Dra?|Mtr[oa]|Ing|Lic)\.\s*/, "")) : <UserRound className="size-8" />}
            </span>
            <p className="text-[17px] font-semibold tracking-[-0.01em]">{tutor?.name ?? "Sin tutor asignado"}</p>
            <p className="text-[13px] text-muted-foreground">
              {tutor ? "Tu tutor académico" : "Coordinación te asignará uno; mientras, tu mensaje lo atiende el área de Tutorías."}
            </p>
            {tutor?.email && (
              <Link
                href={`/alumno/correo/nuevo?para=${tutor.code}`}
                className="st-press mt-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-[13px] font-semibold text-primary"
              >
                <Mail className="size-4 shrink-0" aria-hidden /> Escribir correo
              </Link>
            )}
          </section>

          {/* --- Nuevo mensaje --- */}
          <SectionCard title="Escribe a tu tutor" bodyClassName="px-5 pb-5">
            <TutorMessageForm topics={topics} />
          </SectionCard>
        </div>

        {/* --- Conversaciones --- */}
        <section aria-label="Mis mensajes" className="min-w-0">
          {messages.length === 0 ? (
            <div className="st-surface">
              <EmptyNote icon={MessagesSquare} title="Aún no le escribes a tu tutor" description="Tus mensajes y sus respuestas aparecerán aquí." />
            </div>
          ) : (
            <ol className="st-stagger flex flex-col gap-4">
              {messages.map((m) => (
                <li key={m.id} className="st-surface flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.topic} · {m.id}
                      </p>
                    </div>
                    <Chip tone={m.resolution ? "green" : "blue"}>{CASE_STATUS[m.status].label}</Chip>
                  </div>
                  {/* Mensaje del alumno: burbuja del color primario, a la derecha */}
                  <div className="ml-auto max-w-[85%]">
                    <p className="rounded-[18px] rounded-br-[6px] bg-primary px-3.5 py-2 text-[15px] leading-snug text-primary-foreground [overflow-wrap:anywhere]">
                      {m.description}
                    </p>
                    <p className="mt-1 text-right text-[11px] text-muted-foreground">{formatDateTime(m.createdAt)}</p>
                  </div>
                  {/* Respuestas del personal: burbujas grises, a la izquierda */}
                  {m.replies.map((r, i) => (
                    <div key={i} className="mr-auto max-w-[85%]">
                      <p className="rounded-[18px] rounded-bl-[6px] bg-foreground/[0.07] px-3.5 py-2 text-[15px] leading-snug [overflow-wrap:anywhere]">{r.text}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {r.by} · {formatDateTime(r.at)}
                      </p>
                    </div>
                  ))}
                  {m.resolution && (
                    <p className="rounded-xl bg-[#1e7b4f]/10 px-3.5 py-2.5 text-[13px] text-[#17633f] dark:bg-emerald-400/12 dark:text-emerald-300 [overflow-wrap:anywhere]">
                      <strong>Resuelto:</strong> {m.resolution}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
