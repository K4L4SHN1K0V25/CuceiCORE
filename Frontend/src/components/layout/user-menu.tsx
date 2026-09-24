"use client";

/**
 * Menú desplegable del usuario (avatar en el encabezado).
 *
 * Client Component: el menú de Base UI maneja estado de apertura y foco.
 * Al pulsar el avatar se despliega un panel con el nombre y el rol del
 * usuario, y la opción "Cerrar sesión", que navega a la pantalla de acceso.
 */
import Link from "next/link";
import { LogOut } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/lib/routes";
import { getInitials } from "@/lib/utils";

interface UserMenuProps {
  /** Nombre completo; también se usa para calcular las iniciales del avatar. */
  name: string;
  /** Etiqueta del rol activo, p. ej. "Alumno". */
  roleLabel: string;
}

/** Avatar clicable con el menú desplegable del usuario. */
export function UserMenu({ name, roleLabel }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label="Menú de usuario"
      >
        {/* Sin foto de perfil: el avatar muestra las iniciales del nombre */}
        <Avatar>
          <AvatarFallback>{getInitials(name)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      {/* `align="end"` alinea el panel al borde derecho del avatar para que no se salga de la pantalla */}
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <p className="text-sm font-medium text-foreground">{name}</p>
            <p className="text-xs text-muted-foreground">{roleLabel}</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* `render` convierte el ítem del menú en un <Link> de Next */}
        <DropdownMenuItem render={<Link href={ROUTES.login} />}>
          <LogOut />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
