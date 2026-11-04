/** Bandeja de correo del portal "admin" ("/admin/correo"). */
import type { Metadata } from "next";

import { MailInboxPage } from "@/components/mail/mail-pages";

export const metadata: Metadata = { title: "Correo" };

export default function Page({ searchParams }: { searchParams: Promise<{ carpeta?: string }> }) {
  return <MailInboxPage role="admin" searchParams={searchParams} />;
}
