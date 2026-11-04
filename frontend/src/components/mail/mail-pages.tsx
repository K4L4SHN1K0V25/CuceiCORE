/**
 * Páginas del correo interno, iguales en los tres portales: bandeja (recibidos
 * y enviados), detalle y redactar. Las rutas de cada portal solo indican el rol.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Inbox, Paperclip, PenSquare, Reply } from "lucide-react";

import { MailComposeForm } from "@/components/mail/mail-compose-form";
import { MailMarkRead } from "@/components/mail/mail-mark-read";
import { EmptyNote, LargeTitle, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getMail, getMailFolder, getMailPeople } from "@/services/mail";
import type { Role } from "@/types/roles";

/** Enlace con forma de botón principal. */
const PRIMARY_LINK = "st-press inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground";
/** Enlace con forma de botón suave. */
const SOFT_LINK = "st-press inline-flex h-9 items-center gap-2 rounded-full bg-primary/10 px-4 text-[13px] font-semibold text-primary";

/** Recibidos o enviados, según `?carpeta=enviados`. */
export async function MailInboxPage({ role, searchParams }: { role: Role; searchParams: Promise<{ carpeta?: string }> }) {
  await requireRole(role);
  const sent = (await searchParams).carpeta === "enviados";
  const items = await getMailFolder(sent ? "sent" : "inbox");
  const base = `/${role}/correo`;

  return (
    <>
      <LargeTitle
        eyebrow="Simulación interna: nada sale a internet"
        title="Correo"
        actions={<Link href={`${base}/nuevo`} className={PRIMARY_LINK}><PenSquare className="size-4" aria-hidden /> Redactar</Link>}
      />
      <nav aria-label="Carpetas" className="mb-4 inline-flex rounded-[10px] bg-foreground/[0.07] p-0.5">
        {[{ label: "Recibidos", href: base, active: !sent }, { label: "Enviados", href: `${base}?carpeta=enviados`, active: sent }].map((tab) => (
          <Link key={tab.label} href={tab.href} aria-current={tab.active ? "page" : undefined}
            className={cn("flex h-8 items-center rounded-[8px] px-4 text-[13px] font-medium", tab.active ? "bg-card shadow-sm" : "text-foreground/70 hover:text-foreground")}>
            {tab.label}
          </Link>
        ))}
      </nav>
      <SectionCard>
        {items.length === 0 ? (
          <EmptyNote icon={Inbox} title={sent ? "No has enviado correos" : "No tienes correos"} description={sent ? "Los correos que envíes aparecerán aquí." : "Aquí llegan los correos de otras personas y los avisos del sistema."} />
        ) : (
          <RowList>
            {items.map((m) => {
              const unread = !sent && !m.read;
              return (
                <Row
                  key={m.id}
                  href={`${base}/${m.id}`}
                  highlighted={unread}
                  title={<span className={cn("line-clamp-1", !unread && "font-medium")}>{m.subject}</span>}
                  subtitle={<span className="line-clamp-1">{sent ? `Para: ${m.recipients.join(", ")}` : m.sender} · {m.preview}</span>}
                  trailing={
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {m.fileCount > 0 && <Paperclip className="size-3.5" role="img" aria-label={`${m.fileCount} adjuntos`} />}
                      {unread && <span className="sr-only">Sin leer</span>}
                      <span className="hidden sm:inline">{formatDateTime(m.createdAt)}</span>
                    </span>
                  }
                  chevron
                />
              );
            })}
          </RowList>
        )}
      </SectionCard>
    </>
  );
}

/** Correo completo con sus adjuntos y, si lo envió otra persona, el botón de responder. */
export async function MailDetailPage({ role, params }: { role: Role; params: Promise<{ id: string }> }) {
  const user = await requireRole(role);
  const mail = await getMail((await params).id);
  if (!mail) notFound();
  const base = `/${role}/correo`;
  const canReply = mail.senderCode !== null && mail.senderCode !== user.code;
  const subject = mail.subject.startsWith("Re: ") ? mail.subject : `Re: ${mail.subject}`;

  return (
    <>
      {!mail.read && mail.senderCode !== user.code && <MailMarkRead mailId={mail.id} />}
      <LargeTitle
        eyebrow={<Link href={base} className="hover:underline">Correo</Link>}
        title={<span className="break-words">{mail.subject}</span>}
        actions={canReply && <Link href={`${base}/nuevo?para=${mail.senderCode}&asunto=${encodeURIComponent(subject.slice(0, 120))}`} className={SOFT_LINK}><Reply className="size-4" aria-hidden /> Responder</Link>}
      />
      <SectionCard bodyClassName="flex flex-col gap-4 p-5">
        <dl className="grid gap-1 text-[13px] sm:grid-cols-[auto_1fr] sm:gap-x-3">
          <dt className="font-medium text-muted-foreground">De</dt>
          <dd>{mail.sender}</dd>
          <dt className="font-medium text-muted-foreground">Para</dt>
          <dd>{mail.recipients.join(", ")}</dd>
          <dt className="font-medium text-muted-foreground">Fecha</dt>
          <dd>{formatDateTime(mail.createdAt)}</dd>
        </dl>
        <p className="border-t border-border pt-4 text-[15px] break-words whitespace-pre-wrap">{mail.body}</p>
        {mail.files.length > 0 && (
          <ul className="flex flex-wrap gap-2 border-t border-border pt-4">
            {mail.files.map((f) => (
              <li key={f.index} className="max-w-full">
                <a href={`/api/correo/${mail.id}/${f.index}`} className={cn(SOFT_LINK, "max-w-full")}>
                  <Download className="size-4 shrink-0" aria-hidden /> <span className="truncate">{f.name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}

/** Redactar; `?para=<código>` y `?asunto=` llenan los campos al responder. */
export async function MailComposePage({ role, searchParams }: { role: Role; searchParams: Promise<{ para?: string; asunto?: string }> }) {
  await requireRole(role);
  const { para, asunto } = await searchParams;
  const people = await getMailPeople();

  return (
    <>
      <LargeTitle eyebrow={<Link href={`/${role}/correo`} className="hover:underline">Correo</Link>} title="Redactar" />
      <SectionCard bodyClassName="p-5">
        <MailComposeForm role={role} people={people} initialTo={people.filter((p) => p.code === para)} initialSubject={asunto ?? ""} />
      </SectionCard>
    </>
  );
}
