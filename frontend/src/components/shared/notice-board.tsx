/**
 * Tablero de avisos institucionales (calendario, trámites, materias).
 *
 * Pensado para leerse sin esfuerzo: cada aviso es una fila con una "hoja de
 * calendario" (día y mes grandes), el tipo de aviso con ícono y color, el
 * título, una frase de qué hacer y cuánto falta en palabras ("En 5 días").
 * Lo que está ocurriendo hoy se marca con el acento de "ahora" (dorado).
 *
 * Server Component: solo pinta los avisos que recibe (ver `config/notices.ts`).
 */
import { BookOpen, CalendarDays, FileText, type LucideIcon, Megaphone } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NOTICE_CATEGORY_LABELS, noticeTiming, type Notice, type NoticeCategory } from "@/config/notices";
import { cn } from "@/lib/utils";

/** Ícono y color de cada tipo de aviso (el color nunca va solo: siempre con ícono y texto). */
const CATEGORY_STYLE: Record<NoticeCategory, { icon: LucideIcon; className: string }> = {
  calendario: { icon: CalendarDays, className: "bg-sky-500/10 text-sky-800 dark:text-sky-300" },
  tramites: { icon: FileText, className: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  materias: { icon: BookOpen, className: "bg-violet-500/10 text-violet-800 dark:text-violet-300" },
  general: { icon: Megaphone, className: "bg-muted text-muted-foreground" },
};

/** "dic" a partir de "2026-12-05" (las fechas son de calendario, sin hora: se leen en UTC). */
const month = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: "UTC" }).format(new Date(iso)).replace(".", "");
const day = (iso: string) => Number(iso.slice(8, 10));

/** Periodo en palabras: "5 dic", "7 al 12 dic" o "19 dic al 6 ene". */
function periodLabel({ start, end }: Notice): string {
  if (!end || end === start) return `${day(start)} ${month(start)}`;
  return month(start) === month(end)
    ? `${day(start)} al ${day(end)} ${month(end)}`
    : `${day(start)} ${month(start)} al ${day(end)} ${month(end)}`;
}

interface NoticeBoardProps {
  notices: Notice[];
  now: Date;
  title?: string;
  description?: string;
  className?: string;
}

export function NoticeBoard({
  notices,
  now,
  title = "Avisos y fechas importantes",
  description = "Calendario escolar, trámites y materias de la UdeG.",
  className,
}: NoticeBoardProps) {
  return (
    <Card className={className} data-tour="avisos">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="size-5 text-primary" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {notices.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay avisos por ahora.</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {notices.map((notice) => {
              const { icon: Icon, className: color } = CATEGORY_STYLE[notice.category];
              const timing = noticeTiming(notice, now);
              const live = timing.phase === "en-curso";
              return (
                <li key={notice.id} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                  {/* Hoja de calendario: el día se reconoce sin leer la frase */}
                  <div
                    aria-hidden
                    className={cn(
                      "flex w-14 shrink-0 flex-col items-center justify-center rounded-lg border py-1.5",
                      live ? "border-highlight bg-highlight/15" : "bg-muted/50",
                    )}
                  >
                    <span className="font-heading text-xl leading-none font-semibold tabular-nums">{day(notice.start)}</span>
                    <span className="text-xs uppercase text-muted-foreground">{month(notice.start)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={cn("inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium", color)}>
                        <Icon className="size-3.5" aria-hidden />
                        {NOTICE_CATEGORY_LABELS[notice.category]}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          live ? "rounded-sm bg-highlight px-2 py-0.5 text-highlight-foreground" : "text-muted-foreground",
                        )}
                      >
                        {live ? `En curso · ${timing.label}` : timing.label}
                      </span>
                    </div>
                    <p className="font-medium">{notice.title}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{periodLabel(notice)}.</span> {notice.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
