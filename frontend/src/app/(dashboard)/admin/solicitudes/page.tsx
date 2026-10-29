/**
 * Bandeja de solicitudes ("/admin/solicitudes").
 *
 * Reúne las solicitudes de trámites de todos los alumnos. Filtros por URL:
 *  - `?categoria=` elige un grupo de trámites (chips en la parte superior):
 *    documentos, aclaraciones, credenciales o altas y bajas.
 *  - `?tipo=` elige un solo tipo (llega desde los indicadores del panel).
 *  - `?q=` busca por folio, nombre o código del alumno (formulario GET, sin JS).
 * Las solicitudes se organizan en pestañas:
 *  - Por atender (enviadas), de la más antigua a la más reciente.
 *  - En revisión, también de la más antigua a la más reciente.
 *  - Resueltas (aprobadas y rechazadas), Canceladas y Todas, de la más reciente a la más antigua.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, Search } from "lucide-react";

import { RequestsTable } from "@/components/admin/requests-table";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { REQUEST_CATEGORIES, REQUEST_TYPE_ORDER, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getAdminRequests, type AdminRequestView } from "@/services/admin";
import type { RequestCategory, RequestType } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitudes · Administrativo" };

interface PageProps {
  searchParams: Promise<{ tipo?: string; categoria?: string; q?: string }>;
}

/** Quita acentos y pasa a minúsculas para comparar textos ("Hernández" = "hernandez"). */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Nombre corto de cada categoría para los chips del filtro. */
const CATEGORY_CHIPS: Record<RequestCategory, string> = {
  documento: "Documentos",
  aclaracion: "Aclaraciones",
  credencial: "Credenciales",
  inscripcion: "Altas y bajas",
};

/** Arma la URL de la bandeja conservando la búsqueda. */
function inboxHref(categoria: string | undefined, q: string): string {
  const params = new URLSearchParams();
  if (categoria) params.set("categoria", categoria);
  if (q) params.set("q", q);
  const query = params.toString();
  return query ? `/admin/solicitudes?${query}` : "/admin/solicitudes";
}

/** Bandeja con filtros por categoría o tipo, búsqueda y pestañas por estado. */
export default async function AdminRequestsPage({ searchParams }: PageProps) {
  const { tipo, categoria, q = "" } = await searchParams;
  await requireRole("admin");
  const now = new Date();

  // Solo se acepta un tipo conocido; cualquier otro valor equivale a "todos".
  const type = REQUEST_TYPE_ORDER.find((t) => t === tipo) as RequestType | undefined;
  const category = type ? undefined : (Object.keys(REQUEST_CATEGORIES) as RequestCategory[]).find((c) => c === categoria);
  const query = normalize(q.trim());

  const all = (await getAdminRequests()).filter(
    (v) =>
      (!type || v.request.details.type === type) &&
      (!category || REQUEST_TYPES[v.request.details.type].category === category) &&
      (!query || [v.request.id, v.studentName, v.request.studentCode].some((field) => normalize(field).includes(query))),
  );
  // `getAdminRequests` devuelve de la más reciente a la más antigua; las activas se atienden por antigüedad.
  const views: Record<string, AdminRequestView[]> = {
    atender: all.filter((v) => v.request.status === "enviada").reverse(),
    revision: all.filter((v) => v.request.status === "en-revision").reverse(),
    resueltas: all.filter((v) => v.request.status === "aprobada" || v.request.status === "rechazada"),
    canceladas: all.filter((v) => v.request.status === "cancelada"),
    todas: all,
  };
  const labels: Record<keyof typeof views, string> = {
    atender: "Por atender",
    revision: "En revisión",
    resueltas: "Resueltas",
    canceladas: "Canceladas",
    todas: "Todas",
  };
  const defaultTab = views.atender.length > 0 ? "atender" : views.revision.length > 0 ? "revision" : "todas";

  return (
    <>
      <PageHeader title="Solicitudes" description="Revisa, aprueba o rechaza los trámites que envían los alumnos." />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Filtro por categoría: enlaces que cambian `?categoria=` y conservan la búsqueda */}
        <nav className="flex flex-wrap gap-2" aria-label="Filtrar por trámite">
          {[
            { id: undefined, label: "Todos los trámites" },
            ...(Object.keys(CATEGORY_CHIPS) as RequestCategory[]).map((c) => ({ id: c, label: CATEGORY_CHIPS[c] })),
          ].map((chip) => {
            const active = !type && category === chip.id;
            return (
              <Link
                key={chip.id ?? "all"}
                href={inboxHref(chip.id, q)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-sm border px-3 py-1 text-xs transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {chip.label}
              </Link>
            );
          })}
          {/* Tipo elegido desde el panel: chip activo que se quita volviendo a "Todos" */}
          {type && (
            <span aria-current="page" className="rounded-sm border border-primary bg-primary px-3 py-1 text-xs text-primary-foreground">
              {REQUEST_TYPES[type].title}
            </span>
          )}
        </nav>

        {/* Búsqueda: formulario GET, funciona también sin JavaScript */}
        <form action="/admin/solicitudes" className="flex gap-2" role="search">
          {type && <input type="hidden" name="tipo" value={type} />}
          {category && <input type="hidden" name="categoria" value={category} />}
          <Input name="q" defaultValue={q} placeholder="Folio, nombre o código" aria-label="Buscar solicitudes" className="w-56" />
          <Button type="submit" variant="outline" size="icon" aria-label="Buscar">
            <Search />
          </Button>
        </form>
      </div>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="mb-4 max-w-full justify-start overflow-x-auto [scrollbar-width:none]">
          {Object.keys(views).map((key) => (
            <TabsTrigger key={key} value={key}>
              {labels[key]} ({views[key].length})
            </TabsTrigger>
          ))}
        </TabsList>
        {Object.keys(views).map((key) => (
          <TabsContent key={key} value={key}>
            {views[key].length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Nada por aquí"
                description={query ? "Ninguna solicitud coincide con la búsqueda." : "No hay solicitudes en esta vista."}
              />
            ) : (
              <RequestsTable views={views[key]} now={now} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
