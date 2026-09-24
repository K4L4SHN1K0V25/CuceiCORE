"use client";

/**
 * Botón para alternar entre tema claro y oscuro.
 *
 * Usa `next-themes`, que agrega/quita la clase `.dark` en <html>; las
 * variables de color de `globals.css` reaccionan a esa clase.
 */
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";

/**
 * Alterna el tema: si el tema resuelto (ya aplicando la preferencia del
 * sistema) es oscuro, cambia a claro, y viceversa.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Cambiar tema"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* Ambos íconos se renderizan y el CSS decide cuál mostrar; así se evita
          un parpadeo durante la hidratación, cuando el tema aún no se conoce. */}
      <Sun className="dark:hidden" />
      <Moon className="hidden dark:block" />
    </Button>
  );
}
