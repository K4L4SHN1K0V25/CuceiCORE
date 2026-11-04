/**
 * Inicio del portal del alumno ("/alumno"), diseño estilo Apple.
 *
 *  - Saludo según la hora y el nombre de pila en título grande.
 *  - "Hoy" (clases del día) junto a cuatro indicadores 2×2 cuyas cifras
 *    cuentan hasta su valor: promedio general, créditos (con barra que crece),
 *    semestre y trámites en curso.
 *  - Invitaciones a aulas recién abiertas (si hay), para unirse ahí mismo.
 *  - "Por entregar": actividades accionables, las vencidas primero.
 *  - Móvil: tarjeta marino "Ahora" en lugar de la lista de hoy y solo los dos
 *    indicadores principales.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, ChevronRight, MapPinned } from "lucide-react";

import { InvitationList } from "@/components/student/invitation-list";
import { NowCard, TodayCard } from "@/components/student/now-next-card";
import { TaskListItem } from "@/components/student/task-list-item";
import { CountUp } from "@/components/portal/ui/count-up";
import { EmptyNote, IconTile, ProgressBar, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { REQUEST_STATUS } from "@/config/request-types";
import { isActionable } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatLongDate, minutesInTimeZone, weekdayInTimeZone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getInvitations, getKardexView, getRequestCatalog, getSchedule, getStudentProfile, getStudentRequests, getStudentTasks } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Alumno" };

/** Número máximo de entregas que se listan en el inicio. */
const UPCOMING_LIMIT = 5;

/** Saludo según la hora en Guadalajara (minutos del día). */
function greeting(minutes: number): string {
  if (minutes < 12 * 60) return "Buenos días";
  if (minutes < 19 * 60) return "Buenas tardes";
  return "Buenas noches";
}

/** Nombre de pila: el nombre completo sin los dos apellidos ("Ana Sofía Ramírez Torres" → "Ana Sofía"). */
function givenName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return words.slice(0, Math.max(1, words.length - 2)).join(" ");
}

/** Indicador: etiqueta gris, cifra grande que cuenta y una nota o barra. */
function Stat({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("st-surface flex flex-col gap-1.5 p-[18px]", className)}>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

/** Construye el inicio con los datos del alumno autenticado. */
export default async function AlumnoDashboardPage() {
  const user = await requireRole("alumno");
  const now = new Date();
  const nowMinutes = minutesInTimeZone(now);

  const catalog = await getRequestCatalog();
  const [profile, kardex, tasks, requests, schedule, invitations] = await Promise.all([
    getStudentProfile(),
    getKardexView(),
    getStudentTasks(),
    getStudentRequests(),
    getSchedule(),
    getInvitations(),
  ]);

  // Las vencidas primero; luego las pendientes por fecha.
  const actionable = tasks.filter((t) => isActionable(t.status));
  const upcoming = [...actionable.filter((t) => t.status === "faltante"), ...actionable.filter((t) => t.status === "pendiente")];
  const todaySessions = schedule.filter((e) => e.session.day === weekdayInTimeZone(now));
  const creditsPct = (kardex.approvedCredits / kardex.requiredCredits) * 100;
  // Trámites en curso (enviados o en revisión); el más reciente da la nota
  const openRequests = requests.filter((r) => r.status === "enviada" || r.status === "en-revision");
  const numberClass = "text-[34px] leading-none font-bold tracking-[-0.025em] tabular-nums";

  return (
    <div className="flex flex-col gap-6">
      {/* --- Saludo en título grande --- */}
      <header>
        <p className="text-[13px] text-muted-foreground">
          {greeting(nowMinutes)}
          {/* En móvil no hay barra con la fecha: va junto al saludo */}
          <span className="md:hidden"> · {formatLongDate(now)}</span>
        </p>
        <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{givenName(user.name)}</h1>
      </header>

      <InvitationList invitations={invitations} />

      {/* Primer semestre: todavía no conoce el campus */}
      {profile?.currentSemester === 1 && (
        <Link href="/alumno/mapa" className="st-press-lg st-surface flex items-center gap-3.5 p-4">
          <IconTile icon={MapPinned} className="bg-primary/10 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">¿Eres nuevo en el CUCEI?</span>
            <span className="block text-[13px] text-muted-foreground">Mira dónde estás y encuentra tus salones en el mapa del campus.</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
        </Link>
      )}

      {/* Móvil: la clase en curso o la siguiente */}
      <NowCard todaySessions={todaySessions} nowMinutes={nowMinutes} className="sm:hidden" />

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <TodayCard todaySessions={todaySessions} nowMinutes={nowMinutes} className="hidden sm:flex" />

        {/* --- Indicadores 2×2 --- */}
        <div className="st-stagger grid grid-cols-2 gap-3 self-start">
          <Stat label="Promedio general">
            <CountUp value={kardex.generalAverage ?? 0} decimals={1} className={numberClass} />
            <p className="text-[13px] text-muted-foreground">{kardex.approvedCount} materias acreditadas</p>
          </Stat>
          <Stat label="Créditos">
            <p className={numberClass}>
              <CountUp value={kardex.approvedCredits} />
              <span className="text-[17px] font-medium tracking-normal text-muted-foreground"> / {kardex.requiredCredits}</span>
            </p>
            <ProgressBar value={creditsPct} label="Avance de créditos" className="mt-1" />
          </Stat>
          <Stat label="Semestre" className="hidden sm:flex">
            <p className={numberClass}>{profile?.currentSemester ?? "—"}.º</p>
            <p className="truncate text-[13px] text-muted-foreground">{profile?.career ?? ""}</p>
          </Stat>
          <Link href="/alumno/tramites" className="st-press-lg hidden rounded-2xl sm:block">
            <Stat label="Trámites" className="h-full">
              <CountUp value={openRequests.length} className={numberClass} />
              <p className="truncate text-[13px] text-muted-foreground">
                {openRequests[0]
                  ? `${catalog[openRequests[0].details.type].title} ${REQUEST_STATUS[openRequests[0].status].label.toLowerCase()}`
                  : "Nada en revisión"}
              </p>
            </Stat>
          </Link>
        </div>
      </div>

      {/* --- Por entregar --- */}
      <SectionCard
        title="Por entregar"
        action={actionable.length > 0 ? { href: "/alumno/pendientes", label: actionable.length > UPCOMING_LIMIT ? `Ver las ${actionable.length}` : "Ver todo" } : undefined}
        bodyClassName="pb-1.5"
      >
        {upcoming.length === 0 ? (
          <EmptyNote icon={BookOpenCheck} title="¡Estás al día!" description="No tienes actividades pendientes." />
        ) : (
          <RowList className="border-t border-border">
            {upcoming.slice(0, UPCOMING_LIMIT).map((view) => (
              <TaskListItem key={view.task.id} view={view} now={now} showCourse />
            ))}
          </RowList>
        )}
      </SectionCard>
    </div>
  );
}
