/**
 * Estado de carga del portal administrativo: Next.js lo muestra mientras se renderiza
 * cualquier página del portal; el sidebar permanece y el contenido se
 * sustituye por el esqueleto con la forma del diseño (`PortalSkeleton`).
 */
import { PortalSkeleton } from "@/components/portal/portal-skeleton";

export default function Loading() {
  return <PortalSkeleton />;
}
