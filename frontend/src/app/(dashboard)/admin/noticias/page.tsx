/**
 * Noticias ("/admin/noticias"): lo que muestra el carrusel público del inicio
 * de sesión. El administrativo publica, oculta o borra cada noticia.
 */
import type { Metadata } from "next";
import { Newspaper } from "lucide-react";

import { NewsForm, NewsRowActions } from "@/components/admin/news-parts";
import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { getAdminNews } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Noticias · Administrativo" };

export default async function AdminNewsPage() {
  await requireRole("admin");
  const news = await getAdminNews();

  return (
    <div className="mx-auto flex max-w-[60rem] flex-col gap-5">
      <LargeTitle eyebrow="Se ven en el inicio de sesión, sin necesidad de entrar" title="Noticias" className="mb-0" />

      <SectionCard title="Nueva noticia" bodyClassName="px-5 pb-5">
        <NewsForm />
      </SectionCard>

      <SectionCard title="Publicadas y ocultas" bodyClassName="border-t border-border">
        {news.length === 0 ? (
          <EmptyNote icon={Newspaper} title="Sin noticias" description="El inicio de sesión no mostrará el carrusel hasta que publiques una." />
        ) : (
          <ul className="divide-y divide-border">
            {news.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                    {item.title} <Chip tone={item.isPublished ? "green" : "neutral"}>{item.isPublished ? "Publicada" : "Oculta"}</Chip>
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {item.section} · {item.summary}
                  </p>
                  <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-xs [overflow-wrap:anywhere] text-primary hover:underline">
                    {item.href}
                  </a>
                </div>
                <NewsRowActions id={item.id} title={item.title} published={item.isPublished} />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
