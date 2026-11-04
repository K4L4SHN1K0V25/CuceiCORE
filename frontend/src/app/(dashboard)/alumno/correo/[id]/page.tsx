/** Correo completo en el portal "alumno" ("/alumno/correo/[id]"). */
import type { Metadata } from "next";

import { MailDetailPage } from "@/components/mail/mail-pages";

export const metadata: Metadata = { title: "Correo" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MailDetailPage role="alumno" params={params} />;
}
