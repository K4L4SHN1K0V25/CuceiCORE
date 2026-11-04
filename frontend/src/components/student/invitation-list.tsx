"use client";

/**
 * Invitaciones a aulas recién abiertas: el profesor creó el tablón de un
 * grupo en el que el alumno está inscrito. "Unirme" la acepta y la clase
 * aparece en Mis clases. Se muestra en el inicio y en Mis clases.
 */
import { useTransition } from "react";
import { Loader2, MailOpen } from "lucide-react";
import { toast } from "sonner";

import { CourseBadge } from "@/components/portal/ui/primitives";
import { Button } from "@/components/ui/button";
import { acceptInvitation } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import type { ClassInvitation } from "@/types/offer";

function InvitationRow({ invitation }: { invitation: ClassInvitation }) {
  const [isPending, start] = useTransition();
  const { group, course } = invitation;
  const join = () =>
    start(async () => {
      const result = await safeAction(() => acceptInvitation(group.id));
      if (result.ok) toast.success(result.message ?? "Te uniste a la clase.");
      else if (result.error) toast.error(result.error);
    });
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <CourseBadge name={course.name} color={group.lms.color} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{course.name}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {group.professorName} · {group.section} · NRC {group.id}
        </span>
      </span>
      <Button size="sm" onClick={join} disabled={isPending} className="shrink-0 rounded-full">
        {isPending && <Loader2 className="animate-spin" />} Unirme
      </Button>
    </li>
  );
}

export function InvitationList({ invitations }: { invitations: ClassInvitation[] }) {
  if (invitations.length === 0) return null;
  return (
    <section className="st-surface st-rise overflow-hidden" aria-label="Invitaciones a clases">
      <h2 className="flex items-center gap-2 px-5 pt-4 pb-2 text-[15px] font-semibold">
        <MailOpen className="size-4 text-primary" aria-hidden />
        {invitations.length === 1 ? "Tienes una invitación a una clase" : `Tienes ${invitations.length} invitaciones a clases`}
      </h2>
      <ul className="divide-y divide-border border-t border-border">
        {invitations.map((i) => (
          <InvitationRow key={i.group.id} invitation={i} />
        ))}
      </ul>
    </section>
  );
}
