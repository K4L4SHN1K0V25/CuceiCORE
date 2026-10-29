"use client";

/**
 * Selector de tema: claro, oscuro o daltonismo.
 *
 * Usa `next-themes`, que pone la clase del tema en <html>; las variables de
 * color de `globals.css` reaccionan a esa clase. Cada opción lleva ícono,
 * nombre y una línea que explica para qué sirve, para que nadie tenga que
 * adivinar qué hace el botón.
 */
import { Eye, Moon, Palette, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Temas disponibles; `value` es la clase que define `globals.css`. */
const THEMES = [
  { value: "light", label: "Claro", hint: "Fondo claro, colores suaves", icon: Sun },
  { value: "dark", label: "Oscuro", hint: "Azul marino y dorado; cansa menos la vista de noche", icon: Moon },
  { value: "daltonismo", label: "Daltonismo", hint: "Colores que se distinguen sin depender del rojo y verde", icon: Eye },
] as const;

/** Botón "Tema" con el menú de los tres temas. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" aria-label="Cambiar tema de colores" data-tour="tema" />}>
        <Palette />
        {/* El texto se oculta en móvil por espacio; el aria-label lo sigue anunciando */}
        <span className="hidden sm:inline">Tema</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tema de colores</DropdownMenuLabel>
          {/* "system" (preferencia del sistema) se muestra como Claro hasta que se elija uno */}
          <DropdownMenuRadioGroup value={theme === "system" ? undefined : theme} onValueChange={(value) => setTheme(value)}>
            {THEMES.map(({ value, label, hint, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} className="items-start py-2">
                <Icon className="mt-0.5" />
                <span className="flex flex-col">
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
