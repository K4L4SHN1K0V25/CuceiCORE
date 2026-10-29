/**
 * "Mi perfil" ("/alumno/perfil"): el "Actualizar tu CLAVE y datos de
 * contacto" de SIATCE. Aviso de privacidad, datos de contacto y cambio de
 * contraseña (que cierra las sesiones de otros equipos).
 */
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ContactForm, PasswordForm } from "@/components/student/profile-forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/dal";
import { getContactInfo } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mi perfil" };

/** Contacto y contraseña. */
export default async function ProfilePage() {
  await requireRole("alumno");
  const contact = await getContactInfo();

  return (
    <>
      <PageHeader title="Mi perfil" description="Tu contraseña y los datos con los que Control Escolar te avisa de tus trámites." />

      <Alert className="mb-6">
        <ShieldCheck />
        <AlertDescription>
          Control Escolar protege tus datos personales conforme a la Ley de Protección de Datos Personales: solo los conocen
          las autoridades del Centro Universitario para fines académicos y administrativos. Usa una contraseña segura y no la
          compartas.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Datos de contacto</CardTitle>
            <CardDescription>Te servirán para recibir avisos importantes de tus trámites.</CardDescription>
          </CardHeader>
          <CardContent>
            <ContactForm contact={contact} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Contraseña</CardTitle>
            <CardDescription>Al cambiarla se cierran tus sesiones abiertas en otros equipos.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
