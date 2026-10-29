/**
 * "Mi tutor" ("/alumno/tutor"): el "Interactúa con tu tutor" de SIATCE.
 *
 *  - Tarjeta del tutor asignado (nombre y correo).
 *  - Formulario para escribirle (se registra como caso de tutorías que
 *    atiende el personal en Problemáticas).
 *  - Mensajes enviados con su estado, las respuestas (notas de seguimiento)
 *    y cómo se resolvió.
 */
import type { Metadata } from "next";
import { Mail, MessagesSquare, UserRound } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TutorMessageForm } from "@/components/student/tutor-message-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CASE_STATUS } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { getTutorView } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mi tutor" };

/** Tutor, formulario y mensajes. */
export default async function TutorPage() {
  await requireRole("alumno");
  const { tutor, topics, messages } = await getTutorView();

  return (
    <>
      <PageHeader title="Mi tutor" description="Aprovecha la tutoría para lograr tu integración, permanencia y egreso de la carrera." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6">
          {/* --- Tutor asignado --- */}
          <Card>
            <CardHeader>
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <UserRound className="size-5" aria-hidden />
              </span>
              <CardTitle>{tutor?.name ?? "Sin tutor asignado"}</CardTitle>
              <CardDescription>
                {tutor ? "Tu tutor académico" : "Coordinación te asignará uno; mientras, tu mensaje lo atiende el área de Tutorías."}
              </CardDescription>
            </CardHeader>
            {tutor?.email && (
              <CardContent>
                <a href={`mailto:${tutor.email}`} className="tap-target inline-flex items-center gap-2 text-sm text-primary hover:underline [overflow-wrap:anywhere]">
                  <Mail className="size-4 shrink-0" aria-hidden /> {tutor.email}
                </a>
              </CardContent>
            )}
          </Card>

          {/* --- Nuevo mensaje --- */}
          <Card>
            <CardHeader>
              <CardTitle>Escribe a tu tutor</CardTitle>
            </CardHeader>
            <CardContent>
              <TutorMessageForm topics={topics} />
            </CardContent>
          </Card>
        </div>

        {/* --- Mensajes enviados --- */}
        <section className="lg:col-span-2">
          <h2 className="mb-3 font-heading text-lg font-medium">Mis mensajes</h2>
          {messages.length === 0 ? (
            <EmptyState icon={MessagesSquare} title="Aún no le escribes a tu tutor" description="Tus mensajes y sus respuestas aparecerán aquí." />
          ) : (
            <ol className="flex flex-col gap-4">
              {messages.map((m) => (
                <li key={m.id}>
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>{m.title}</CardTitle>
                        <Badge variant="secondary">{CASE_STATUS[m.status].label}</Badge>
                      </div>
                      <CardDescription>
                        {m.topic} · {formatDateTime(m.createdAt)} · {m.id}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 text-sm">
                      <p className="[overflow-wrap:anywhere]">{m.description}</p>
                      {m.replies.map((r, i) => (
                        <div key={i} className="rounded-md border-l-2 border-primary bg-muted/60 p-3">
                          <p className="text-xs text-muted-foreground">
                            {r.by} · {formatDateTime(r.at)}
                          </p>
                          <p className="mt-1 [overflow-wrap:anywhere]">{r.text}</p>
                        </div>
                      ))}
                      {m.resolution && (
                        <p className="rounded-md bg-emerald-500/10 p-3 text-emerald-900 dark:text-emerald-200 [overflow-wrap:anywhere]">
                          <strong>Resuelto:</strong> {m.resolution}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
