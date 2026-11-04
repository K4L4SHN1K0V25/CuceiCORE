/**
 * "Mapa del campus" ("/alumno/mapa"): el campus con la ubicación del alumno en
 * tiempo real y un buscador de edificios. `?edificio=X` abre con ese edificio
 * elegido, como hacen los enlaces de "Cómo llegar" del horario y las clases.
 */
import type { Metadata } from "next";

import { CampusMap } from "@/components/campus/campus-map";
import { LargeTitle } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mapa del campus" };

interface PageProps {
  searchParams: Promise<{ edificio?: string | string[] }>;
}

/** Título y mapa; `CampusMap` descarta una clave de edificio que no exista. */
export default async function CampusMapPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { edificio } = await searchParams;

  return (
    <>
      <LargeTitle eyebrow="CUCEI" title="Mapa del campus" />
      <CampusMap initialPlaceKey={typeof edificio === "string" ? edificio : undefined} />
    </>
  );
}
