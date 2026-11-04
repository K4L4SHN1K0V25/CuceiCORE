/** Correo completo en el portal "profesor" ("/profesor/correo/[id]"). */
import type { Metadata } from "next";

import { MailDetailPage } from "@/components/mail/mail-pages";

export const metadata: Metadata = { title: "Correo" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MailDetailPage role="profesor" params={params} />;
}
