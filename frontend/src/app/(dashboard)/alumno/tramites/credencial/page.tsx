/**
 * "Credencial" ("/alumno/tramites/credencial"): foto, firma e identificación
 * para tramitar la credencial de alumno (`CredentialForm`) junto a una vista
 * previa de cómo luce la credencial UdeG. Si ya hay una solicitud en proceso,
 * se muestra el aviso con su folio en lugar del formulario (la API tampoco
 * permite otra).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Clock } from "lucide-react";

import { LionMark } from "@/components/brand/lion-mark";
import { CredentialForm } from "@/components/student/credential-form";
import { requireRole } from "@/lib/auth/dal";
import { getInitials } from "@/lib/utils";
import { getStudentProfile, getStudentRequests } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Credencial" };

/** Formulario de credencial (o aviso) con la credencial de muestra. */
export default async function CredentialPage() {
  const user = await requireRole("alumno");
  const [requests, profile] = await Promise.all([getStudentRequests(), getStudentProfile()]);
  const active = requests.find((r) => r.details.type === "credencial" && (r.status === "enviada" || r.status === "en-revision"));

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <section className="st-surface p-5 sm:p-6">
        {active ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Clock className="size-6" aria-hidden />
            </span>
            <h2 className="text-[17px] font-semibold">Ya tienes una solicitud de credencial en proceso</h2>
            <p className="max-w-md text-[13px] text-muted-foreground">
              Control Escolar está revisando tus documentos (folio{" "}
              <Link href={`/alumno/tramites/${active.id}`} className="font-medium text-primary hover:underline">
                {active.id}
              </Link>
              ). Te avisaremos cuando puedas recogerla en ventanilla.
            </p>
          </div>
        ) : (
          <>
            <h2 className="mb-1 text-[17px] font-semibold">Sube tu foto y firma</h2>
            <p className="mb-5 text-[13px] text-muted-foreground">Foto, firma e identificación con fotografía para iniciar el trámite de tu credencial.</p>
            <CredentialForm />
          </>
        )}
      </section>

      {/* Vista previa de la credencial: tarjeta marino con el león y los datos del alumno */}
      <aside className="st-rise lg:sticky lg:top-20" aria-label="Vista previa de la credencial">
        <div className="relative aspect-[1.586] overflow-hidden rounded-[18px] bg-gradient-to-br from-[#16386e] to-[#0b1e3f] p-5 text-white shadow-[0_20px_40px_-20px_rgb(11_30_63/70%)]">
          <LionMark className="absolute -right-6 -bottom-6 size-36 opacity-15" />
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#e3b23c]">UNIVERSIDAD DE GUADALAJARA · CUCEI</p>
          <div className="mt-5 flex items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-xl bg-white/15 text-lg font-semibold">{getInitials(user.name)}</span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">{user.name}</p>
              <p className="text-xs text-white/75 tabular-nums">{user.code}</p>
            </div>
          </div>
          <p className="absolute bottom-4 left-5 text-[11px] text-white/75">
            {profile?.career ?? "Alumno"} · Ingreso {profile?.admissionCalendar ?? "—"}
          </p>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">Así se verá tu credencial con la foto que subas.</p>
      </aside>
    </div>
  );
}
