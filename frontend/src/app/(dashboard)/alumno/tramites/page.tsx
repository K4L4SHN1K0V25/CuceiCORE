/**
 * Página "Trámites" ("/alumno/tramites"), el menú de SIATCE en CuceiCORE.
 *
 *  - Ficha del alumno (código, ingreso, carrera, estatus).
 *  - Seis tarjetas: solicitud de documentos, solicitudes varias y
 *    aclaraciones, foto y firma para la credencial, altas y bajas, datos de
 *    contacto y contraseña, y tutor.
 *  - "Mis trámites": historial con estado, respuesta y comprobante en PDF
 *    (lo que en SIATCE es "Respuestas e impresión de comprobantes").
 *
 * `?enviadas=TR-…,TR-…` llega desde el carrito de documentos y muestra un aviso
 * con los folios creados.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, FileDown, FileText, KeyRound, UsersRound } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { REQUEST_CATEGORIES, REQUEST_TYPES, responseNote } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentProfile, getStudentRequests } from "@/services/student";
import type { RequestCategory, StudentRequest } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Trámites" };

interface PageProps {
  searchParams: Promise<{ enviadas?: string }>;
}

/** Tarjeta del menú: ícono, título, descripción y uno o más botones. */
function MenuCard({ icon: Icon, title, description, links }: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  description: string;
  links: { href: string; label: string }[];
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardFooter className="mt-auto flex flex-wrap gap-2">
        {links.map((l, i) => (
          <Link key={l.href} href={l.href} className={buttonVariants({ variant: i === 0 ? "default" : "outline", size: "sm" })}>
            {l.label}
          </Link>
        ))}
      </CardFooter>
    </Card>
  );
}

/** "2 x Constancia con horario" para documentos; el título del trámite en los demás. */
function requestLabel(r: StudentRequest): string {
  const title = REQUEST_TYPES[r.details.type].title;
  return "copies" in r.details ? `${r.details.copies} x ${title}` : title;
}

/** Botón principal de cada categoría. */
const CATEGORY_CTA: Record<RequestCategory, string> = {
  documento: "Solicitar documentos",
  aclaracion: "Ver trámites disponibles",
  credencial: "Subir documentos",
  inscripcion: "Solicitar alta",
};

/** Menú de trámites + historial de solicitudes. */
export default async function StudentRequestsPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { enviadas } = await searchParams;
  const [profile, requests] = await Promise.all([getStudentProfile(), getStudentRequests()]);
  // Solo se anuncian folios que de verdad son del alumno (el parámetro llega por URL).
  const sent = (enviadas ?? "").split(",").filter((id) => requests.some((r) => r.id === id));

  return (
    <>
      <PageHeader title="Trámites" description="Solicita documentos, aclaraciones y movimientos escolares sin acudir a ventanilla." />

      {sent.length > 0 && (
        <Alert className="mb-6">
          <CircleCheck />
          <AlertTitle>{sent.length === 1 ? "Se registró tu solicitud" : `Se registraron ${sent.length} solicitudes`}</AlertTitle>
          <AlertDescription>
            Folios {sent.join(", ")}. No necesitas pagar antes de recibir tus documentos: basta con el comprobante de cada trámite.
          </AlertDescription>
        </Alert>
      )}

      {/* --- Ficha del alumno --- */}
      {profile && (
        <Card className="mb-6">
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-5">
              {[
                ["Código", profile.code],
                ["Ingreso", profile.admissionCalendar],
                ["Carrera", profile.career],
                ["Semestre", `${profile.currentSemester}.º`],
                ["Estatus", `Alumno ${profile.status.toLowerCase()}`],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}

      {/* --- Menú de trámites --- */}
      <div className="stagger mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(Object.keys(REQUEST_CATEGORIES) as RequestCategory[]).map((category) => {
          const info = REQUEST_CATEGORIES[category];
          const links = [{ href: info.href, label: CATEGORY_CTA[category] }];
          if (category === "inscripcion") links.push({ href: "/alumno/tramites/nuevo?tipo=baja-materia", label: "Solicitar baja" });
          return <MenuCard key={category} icon={info.icon} title={info.title} description={info.description} links={links} />;
        })}
        <MenuCard
          icon={KeyRound}
          title="Contraseña y datos de contacto"
          description="Cambia tu contraseña y mantén al día tu correo alterno y teléfonos para recibir avisos de tus trámites."
          links={[{ href: "/alumno/perfil", label: "Modificar datos" }]}
        />
        <MenuCard
          icon={UsersRound}
          title="Interactúa con tu tutor"
          description="Escríbele a tu tutor para lograr tu integración, permanencia y egreso de la carrera."
          links={[{ href: "/alumno/tutor", label: "Tutoría" }]}
        />
      </div>

      {/* --- Historial: respuestas y comprobantes --- */}
      <h2 className="mb-3 font-heading text-lg font-medium">Mis trámites</h2>
      {requests.length === 0 ? (
        <EmptyState icon={FileText} title="Aún no tienes solicitudes" description="Elige un trámite del menú para comenzar." />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Folio</TableHead>
                <TableHead>Trámite</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Respuesta</TableHead>
                <TableHead className="text-right">Comprobante</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((r) => {
                const note = responseNote(r.history);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/alumno/tramites/${r.id}`} className="tap-target text-primary hover:underline">
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell>{requestLabel(r)}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDate(r.createdAt)}</TableCell>
                    <TableCell>
                      <RequestStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className={cn("max-w-64 truncate text-xs", !note && "text-muted-foreground")} title={note}>
                      {note ?? "Respuesta no disponible"}
                    </TableCell>
                    <TableCell className="text-right">
                      {/* Descarga directa: el Route Handler reenvía el PDF de la API */}
                      <a
                        href={`/api/tramites/${r.id}/comprobante`}
                        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                        aria-label={`Comprobante de ${r.id}`}
                      >
                        <FileDown />
                      </a>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
