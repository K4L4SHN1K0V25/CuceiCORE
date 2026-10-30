"use client";

/**
 * Menú desplegable del usuario (avatar en el encabezado).
 *
 * Client Component: el menú de Base UI maneja estado de apertura y foco.
 * Al pulsar el avatar se despliega un panel con:
 *  - Nombre, código, correo y área del usuario autenticado.
 *  - "Cambiar de portal": solo si el usuario tiene más de un rol (p. ej. un
 *    profesor con permisos administrativos); enlaza a los otros dashboards.
 *  - "Ver recorrido guiado": vuelve a abrir el tutorial del portal.
 *  - "Cerrar sesión": invoca la Server Action `logout`.
 */
import { useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, Compass, Loader2, LogOut, UserRoundCog } from "lucide-react";

import { startTour } from "@/components/layout/guided-tour";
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
import { logout } from "@/lib/auth/actions";
import { dashboardPathFor } from "@/lib/routes";
import { cn, getInitials } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/types/roles";
import type { User } from "@/types/user";

interface UserMenuProps {
  /** Usuario autenticado. */
  user: User;
  /** Portal (rol) que se está visualizando; se excluye de "Cambiar de portal". */
  activeRole: Role;
  /** Disparador propio (p. ej. la tarjeta de usuario del sidebar del alumno); por defecto, el avatar. */
  children?: React.ReactNode;
  /** Clases del disparador cuando se usa uno propio. */
  triggerClassName?: string;
  /** Lado en que se abre el panel: abajo (encabezado) o arriba (pie del sidebar). */
  side?: "top" | "bottom";
}

/** Avatar clicable con el menú desplegable del usuario. */
export function UserMenu({ user, activeRole, children, triggerClassName, side = "bottom" }: UserMenuProps) {
  // `useTransition` marca el cierre de sesión como pendiente mientras la
  // Server Action se ejecuta, para mostrar un indicador de carga.
  const [isLoggingOut, startTransition] = useTransition();
  // Portales a los que puede cambiar: sus roles excepto el actual.
  const otherRoles = user.roles.filter((role) => role !== activeRole);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-tour="usuario"
        className={cn(
          "relative flex items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5",
          triggerClassName,
        )}
        aria-label="Menú de usuario"
      >
        {/* Sin foto de perfil: el avatar muestra las iniciales del nombre */}
        {children ?? (
          <Avatar>
            <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
          </Avatar>
        )}
      </DropdownMenuTrigger>
      {/* `align="end"` alinea el panel al borde derecho del avatar; arriba (pie del sidebar) se alinea al inicio */}
      <DropdownMenuContent align={side === "top" ? "start" : "end"} side={side} className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">{user.name}</span>
            <span className="font-mono text-xs">{user.code}</span>
            <span className="truncate text-xs">{user.email}</span>
            <span className="text-xs">{user.department}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        {/* Contraseña y datos de contacto (por ahora solo el portal del alumno los tiene) */}
        {user.roles.includes("alumno") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/alumno/perfil" />}>
              <UserRoundCog />
              Mi perfil
            </DropdownMenuItem>
          </>
        )}

        {otherRoles.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Cambiar de portal</DropdownMenuLabel>
              {otherRoles.map((role) => (
                // `render` convierte el ítem del menú en un <Link> de Next
                <DropdownMenuItem key={role} render={<Link href={dashboardPathFor(role)} />}>
                  <ArrowLeftRight />
                  Portal {ROLE_LABELS[role]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startTour}>
          <Compass />
          Ver recorrido guiado
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={isLoggingOut}
          // `closeOnClick={false}` mantiene el menú abierto para que se vea el indicador de carga.
          closeOnClick={false}
          onClick={() => startTransition(() => logout())}
        >
          {isLoggingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
