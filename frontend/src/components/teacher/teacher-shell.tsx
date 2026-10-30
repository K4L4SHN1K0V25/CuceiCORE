/**
 * Shell del portal del profesor: el `PortalShell` sin barra superior de
 * escritorio (igual a los mockups), con el número de entregas por revisar
 * junto a "Tareas" y de calificaciones presenciales por asentar junto a
 * "Calificaciones"; avatar violeta y el código en la tarjeta del usuario.
 */
import { PortalShell } from "@/components/portal/portal-shell";
import { getTeacherClasses } from "@/services/teacher";
import type { User } from "@/types/user";

export async function TeacherShell({ user, children }: { user: User; children: React.ReactNode }) {
  const classes = await getTeacherClasses();
  const toReview = classes.reduce((sum, c) => sum + c.toReviewCount, 0);
  const presencial = classes.reduce((sum, c) => sum + c.presencialPendingCount, 0);

  return (
    <PortalShell
      role="profesor"
      user={user}
      badges={{ "/profesor/tareas": toReview, "/profesor/calificaciones": presencial }}
      userDetail={user.code}
      avatarClassName="bg-[#6e4fc4] text-white"
    >
      {children}
    </PortalShell>
  );
}
