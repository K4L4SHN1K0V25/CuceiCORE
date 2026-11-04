/** Redactar correo en el portal "profesor" ("/profesor/correo/nuevo"). */
import type { Metadata } from "next";

import { MailComposePage } from "@/components/mail/mail-pages";

export const metadata: Metadata = { title: "Redactar correo" };

export default function Page({ searchParams }: { searchParams: Promise<{ para?: string; asunto?: string }> }) {
  return <MailComposePage role="profesor" searchParams={searchParams} />;
}
