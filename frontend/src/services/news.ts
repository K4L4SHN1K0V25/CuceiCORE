/**
 * Noticias públicas para el carrusel del inicio de sesión.
 *
 * `server-only`: se ejecuta exclusivamente en el servidor.
 */
import "server-only";

import { apiRequest } from "@/lib/api/client";
import type { NewsItem } from "@/types/news";

/**
 * Noticias publicadas. Si la API no responde se devuelve una lista vacía: sin
 * noticias se puede seguir iniciando sesión; sin el login, no.
 *
 * @backend public.news
 */
export async function getPublicNews(): Promise<NewsItem[]> {
  try {
    return await apiRequest<NewsItem[]>("public.news");
  } catch {
    return [];
  }
}
