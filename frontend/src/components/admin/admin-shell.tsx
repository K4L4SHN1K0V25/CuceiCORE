/**
 * Shell del portal administrativo: el `PortalShell` sin barra superior de
 * escritorio (igual a los mockups), con el número de solicitudes por atender
 * junto a "Solicitudes", el de propuestas de horario junto a "Oferta", la sección "Filtros" de la bandeja (pendientes, por
 * vencer y resueltas) y el área del usuario en su tarjeta.
 */
import { PortalShell } from "@/components/portal/portal-shell";
import { getAdminGroups, getRequestQueue } from "@/services/admin";
import type { User } from "@/types/user";

export async function AdminShell({ user, children }: { user: User; children: React.ReactNode }) {
  const [queue, groups] = await Promise.all([getRequestQueue(), getAdminGroups()]);
  const proposals = groups.filter((g) => g.proposal?.status === "pendiente").length;
  const pending = queue.filter((v) => v.request.status === "enviada").length;
  const dueSoon = queue.filter((v) => v.overdue || v.processingDays - v.businessDays <= 1).length;

  return (
    <PortalShell
      role="admin"
      user={user}
      badges={{
        "/admin/solicitudes": pending,
        "/admin/oferta": proposals,
        "/admin/solicitudes?filtro=pendientes": queue.length,
        "/admin/solicitudes?filtro=vencer": dueSoon,
      }}
      extra={{
        label: "Filtros",
        items: [
          { href: "/admin/solicitudes?filtro=pendientes", label: "Pendientes", dot: "bg-primary" },
          { href: "/admin/solicitudes?filtro=vencer", label: "Por vencer", dot: "bg-[#b25e00]" },
          { href: "/admin/solicitudes?filtro=resueltas", label: "Resueltas", dot: "bg-muted-foreground" },
        ],
      }}
      userDetail={user.department}
      avatarClassName="bg-[#0e7c86] text-white"
      width="full"
    >
      {children}
    </PortalShell>
  );
}
