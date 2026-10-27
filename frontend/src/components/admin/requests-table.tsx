/**
 * Tabla de solicitudes de la bandeja administrativa.
 *
 * Una fila por solicitud: folio (enlace al detalle), alumno, trámite con su
 * resumen, área, fecha de recepción, plazo en días hábiles, estado y una
 * acción rápida ("Tomar" si está enviada; "Atender" o "Ver" en otro caso).
 */
import Link from "next/link";

import { RequestDeadline } from "@/components/admin/request-deadline";
import { TakeRequestButton } from "@/components/admin/take-request-button";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatRelative } from "@/lib/format";
import type { AdminRequestView } from "@/services/admin";

/** Tabla con desplazamiento horizontal en pantallas pequeñas. */
export function RequestsTable({ views, now }: { views: AdminRequestView[]; now: Date }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Folio</TableHead>
            <TableHead>Alumno</TableHead>
            <TableHead>Trámite</TableHead>
            <TableHead>Recibida</TableHead>
            <TableHead>Plazo</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {views.map((v) => (
            <TableRow key={v.request.id}>
              <TableCell className="font-mono text-xs">
                <Link href={`/admin/solicitudes/${v.request.id}`} className="tap-target text-primary hover:underline">
                  {v.request.id}
                </Link>
              </TableCell>
              <TableCell>
                <span className="block max-w-48 truncate font-medium" title={v.studentName}>{v.studentName}</span>
                <span className="font-mono text-xs text-muted-foreground">{v.request.studentCode}</span>
              </TableCell>
              <TableCell>
                <span className="block max-w-64 min-w-40 whitespace-normal">{v.typeTitle}</span>
                <span className="block max-w-64 truncate text-xs text-muted-foreground" title={v.summary}>
                  {v.summary}
                </span>
                <span className="block text-xs text-muted-foreground">{v.area}</span>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatDate(v.request.createdAt)}
                <span className="block text-xs text-muted-foreground">{formatRelative(v.request.createdAt, now)}</span>
              </TableCell>
              <TableCell>
                <RequestDeadline {...v} />
              </TableCell>
              <TableCell>
                <RequestStatusBadge status={v.request.status} />
              </TableCell>
              {/* Columna de acción fija a la derecha: en móvil "Tomar"/"Atender" siempre queda a la vista */}
              <TableCell className="sticky right-0 bg-background text-right">
                {v.request.status === "enviada" ? (
                  <TakeRequestButton requestId={v.request.id} size="sm" variant="outline" />
                ) : (
                  <Link
                    href={`/admin/solicitudes/${v.request.id}`}
                    className={buttonVariants({ variant: v.isActive ? "default" : "ghost", size: "sm" })}
                  >
                    {v.isActive ? "Atender" : "Ver"}
                  </Link>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
