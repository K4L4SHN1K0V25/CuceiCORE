/**
 * "Sube tu firma y foto" ("/alumno/tramites/credencial").
 *
 * Indicaciones de SIATCE para la credencial y el formulario `CredentialForm`.
 * Si el alumno ya tiene una solicitud de credencial en proceso, se le muestra
 * con un enlace en lugar del formulario (la API tampoco permite otra).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { CredentialForm } from "@/components/student/credential-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getStudentRequests } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Credencial" };

/** Formulario de credencial, o aviso si ya hay una en proceso. */
export default async function CredentialPage() {
  await requireRole("alumno");
  const active = (await getStudentRequests()).find(
    (r) => r.details.type === "credencial" && (r.status === "enviada" || r.status === "en-revision"),
  );

  return (
    <>
      <Link href="/alumno/tramites" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Trámites
      </Link>
      <PageHeader
        title="Sube tu foto y firma"
        description="Foto, firma e identificación con fotografía para iniciar el trámite de tu credencial de alumno."
      />

      {active ? (
        <Alert>
          <Info />
          <AlertTitle>Ya tienes una solicitud de credencial en proceso</AlertTitle>
          <AlertDescription>
            <p>
              Control Escolar está revisando tus documentos (folio{" "}
              <Link href={`/alumno/tramites/${active.id}`} className="font-medium text-primary hover:underline">
                {active.id}
              </Link>
              ). Te avisaremos cuando puedas recogerla en ventanilla.
            </p>
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardContent>
            <CredentialForm />
          </CardContent>
        </Card>
      )}
    </>
  );
}
