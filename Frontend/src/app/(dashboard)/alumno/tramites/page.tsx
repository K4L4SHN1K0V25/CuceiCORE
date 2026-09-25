/**
 * Página "Trámites" ("/alumno/tramites").
 *
 * Arriba: catálogo de trámites disponibles (cada tarjeta abre el formulario
 * correspondiente). Abajo: historial de solicitudes del alumno con folio,
 * fecha y estado.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Clock, FileText } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { REQUEST_TYPE_ORDER, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency, formatDate } from "@/lib/format";
import { getStudentRequests } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Trámites" };

/** Catálogo de trámites + historial de solicitudes. */
export default async function StudentRequestsPage() {
  const user = await requireRole("alumno");
  const requests = getStudentRequests(user.code);

  return (
    <>
      <PageHeader title="Trámites" description="Solicita documentos y movimientos escolares sin acudir a ventanilla." />

      {/* --- Catálogo --- */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {REQUEST_TYPE_ORDER.map((type) => {
          const info = REQUEST_TYPES[type];
          const Icon = info.icon;
          return (
            <Link
              key={type}
              href={`/alumno/tramites/nuevo?tipo=${type}`}
              className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardHeader>
                  <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <CardTitle>{info.title}</CardTitle>
                  <CardDescription>{info.description}</CardDescription>
                  <p className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{info.cost > 0 ? formatCurrency(info.cost) : "Sin costo"}</span>
                    <span className="flex items-center gap-1">
                      <Clock className="size-3" aria-hidden /> {info.processingDays} días hábiles
                    </span>
                  </p>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* --- Historial --- */}
      <h2 className="mb-3 font-heading text-lg font-medium">Mis solicitudes</h2>
      {requests.length === 0 ? (
        <EmptyState icon={FileText} title="Aún no tienes solicitudes" description="Elige un trámite del catálogo para comenzar." />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Folio</TableHead>
                <TableHead>Trámite</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/alumno/tramites/${r.id}`} className="text-primary hover:underline">
                      {r.id}
                    </Link>
                  </TableCell>
                  <TableCell>{REQUEST_TYPES[r.details.type].title}</TableCell>
                  <TableCell>{formatDate(r.createdAt)}</TableCell>
                  <TableCell>
                    <RequestStatusBadge status={r.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
