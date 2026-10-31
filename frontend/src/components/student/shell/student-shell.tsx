/**
 * Shell del portal del alumno: el `PortalShell` con barra superior (búsqueda
 * a la izquierda, fecha y calendario a la derecha), el contador de
 * actividades por entregar junto a "Pendientes" y el código del alumno en la
 * tarjeta de usuario.
 */
import { PortalShell } from "@/components/portal/portal-shell";
import { isActionable } from "@/lib/academic";
import { formatLongDate } from "@/lib/format";
import { getCurrentCalendar, getStudentTasks } from "@/services/student";
import type { User } from "@/types/user";

export async function StudentShell({ user, children }: { user: User; children: React.ReactNode }) {
  const [tasks, calendar] = await Promise.all([getStudentTasks(), getCurrentCalendar()]);
  const pendingCount = tasks.filter((t) => isActionable(t.status)).length;

  return (
    <PortalShell
      role="alumno"
      user={user}
      badges={{ "/alumno/pendientes": pendingCount }}
      userDetail={user.code}
      topBar={`${formatLongDate(new Date())} · ${calendar}`}
    >
      {children}
    </PortalShell>
  );
}
