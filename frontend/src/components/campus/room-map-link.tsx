/**
 * Enlace de un aula a su edificio en el mapa del campus. Si el texto del aula
 * no corresponde a un módulo conocido no pinta nada, porque el aula es texto
 * libre y un enlace a ningún lado confundiría.
 */
import Link from "next/link";

import { placeFromRoom } from "@/config/campus";

export function RoomMapLink({ room, className, children }: { room: string; className?: string; children: React.ReactNode }) {
  const place = placeFromRoom(room);
  if (!place) return null;
  return (
    <Link href={`/alumno/mapa?edificio=${encodeURIComponent(place.key)}`} aria-label={`Ver ${place.name} en el mapa`} title={`Ver ${place.name} en el mapa`} className={className}>
      {children}
    </Link>
  );
}
