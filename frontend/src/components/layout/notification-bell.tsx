"use client";

/**
 * Campana de avisos del portal (todos los roles): grupo asignado, respuesta a
 * una propuesta de horario, turno de registro e invitación a un aula.
 *
 * Un punto con el número de avisos sin leer; al abrir el menú se marcan como
 * leídos (`markNotificationsRead`). Cada aviso lleva a su pantalla.
 */
import { useTransition } from "react";
import Link from "next/link";
import { Bell, CalendarCheck, CalendarClock, Dices, MailOpen, Scale, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { markNotificationsRead } from "@/lib/actions/notifications";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NotificationKind, NotificationsView } from "@/types/offer";

/** Ícono de cada tipo de aviso. */
const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  asignacion: CalendarCheck,
  propuesta: CalendarClock,
  turno: Dices,
  invitacion: MailOpen,
  pago: Wallet,
  situacion: Scale,
};

export function NotificationBell({ notifications }: { notifications: NotificationsView }) {
  const [, start] = useTransition();
  const { unread, items } = notifications;

  return (
    <DropdownMenu
      // Al abrir, los avisos se dan por vistos.
      onOpenChange={(open) => {
        if (open && unread > 0) start(async () => void (await markNotificationsRead()));
      }}
    >
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="relative" aria-label={unread > 0 ? `Avisos: ${unread} sin leer` : "Avisos"} />}>
        <Bell />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-bold text-white tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70dvh] w-80 overflow-y-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Avisos</DropdownMenuLabel>
          {items.length === 0 && <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">No tienes avisos.</p>}
          {items.map((n) => {
            const Icon = KIND_ICON[n.kind];
            return (
              <DropdownMenuItem key={n.id} render={<Link href={n.href} />} className="items-start gap-2.5 py-2">
                <Icon className={cn("mt-0.5", !n.read && "text-primary")} />
                <span className="flex min-w-0 flex-col">
                  <span className={cn("text-[13px] leading-snug", !n.read && "font-semibold")}>{n.title}</span>
                  {n.body && <span className="text-xs text-muted-foreground">{n.body}</span>}
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</span>
                </span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
