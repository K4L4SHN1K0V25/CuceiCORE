/**
 * "Mi perfil" ("/alumno/perfil"): el "Actualizar tu CLAVE y datos de
 * contacto" de SIATCE, con diseño de cuenta de Apple:
 *  - Cabecera centrada con avatar grande, nombre, código y correo.
 *  - Datos de contacto y contraseña en dos superficies.
 *  - Aviso de privacidad al pie, en texto pequeño.
 */
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

import { ContactForm, PasswordForm } from "@/components/student/profile-forms";
import { SectionCard } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { getInitials } from "@/lib/utils";
import { getContactInfo, getStudentProfile } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mi perfil" };

/** Cuenta, contacto y contraseña. */
export default async function ProfilePage() {
  const user = await requireRole("alumno");
  const [contact, profile] = await Promise.all([getContactInfo(), getStudentProfile()]);

  return (
    <div className="flex flex-col gap-5">
      {/* --- Cabecera de cuenta --- */}
      <header className="st-rise flex flex-col items-center gap-2 pt-2 pb-1 text-center">
        <span aria-hidden className="flex size-24 items-center justify-center rounded-full bg-gradient-to-br from-[#2f74c7] to-[#174a87] text-3xl font-semibold text-white shadow-[0_12px_28px_-12px_rgb(23_74_135/70%)]">
          {getInitials(user.name)}
        </span>
        <h1 className="mt-1 text-[26px] leading-tight font-bold tracking-[-0.022em]">{user.name}</h1>
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {user.code} · {profile?.career ?? "Alumno"} · {contact.email}
        </p>
      </header>

      <div className="st-stagger grid items-start gap-5 lg:grid-cols-2">
        <SectionCard title="Datos de contacto" bodyClassName="px-5 pb-5">
          <p className="mb-4 -mt-1 text-[13px] text-muted-foreground">Te servirán para recibir avisos importantes de tus trámites.</p>
          <ContactForm contact={contact} />
        </SectionCard>
        <SectionCard title="Contraseña" bodyClassName="px-5 pb-5">
          <p className="mb-4 -mt-1 text-[13px] text-muted-foreground">Al cambiarla se cierran tus sesiones abiertas en otros equipos.</p>
          <PasswordForm />
        </SectionCard>
      </div>

      <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Control Escolar protege tus datos personales conforme a la Ley de Protección de Datos Personales: solo los conocen las autoridades del Centro
        Universitario para fines académicos y administrativos. Usa una contraseña segura y no la compartas.
      </p>
    </div>
  );
}
