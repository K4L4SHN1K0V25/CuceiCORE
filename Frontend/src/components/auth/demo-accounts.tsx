"use client";

/**
 * Panel plegable con las cuentas de prueba disponibles.
 *
 * Se renderiza bajo el formulario de acceso cuando el modo demostración está
 * activo (ver `src/app/(auth)/login/page.tsx`). Cada fila muestra código,
 * contraseña y roles; al pulsarla se invoca `onSelect` para rellenar el
 * formulario automáticamente.
 */
import { ChevronDown, KeyRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, type Role } from "@/types/roles";

/** Datos de una cuenta de prueba que se envían al cliente. */
export interface DemoAccount {
  code: string;
  password: string;
  name: string;
  roles: Role[];
}

interface DemoAccountsProps {
  accounts: DemoAccount[];
  /** Se llama con la cuenta elegida. */
  onSelect: (account: DemoAccount) => void;
}

/** Lista plegable de cuentas; cada fila es un botón que rellena el formulario. */
export function DemoAccounts({ accounts, onSelect }: DemoAccountsProps) {
  return (
    // <details> nativo: plegable y accesible sin JavaScript adicional.
    <details className="group rounded-lg border bg-muted/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium select-none [&::-webkit-details-marker]:hidden">
        <KeyRound className="size-4 text-muted-foreground" aria-hidden />
        Cuentas de prueba
        {/* La flecha gira 180° cuando el panel está abierto (`group-open`) */}
        <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <ul className="flex flex-col gap-1 border-t p-2">
        {accounts.map((account) => (
          <li key={account.code}>
            <button
              type="button"
              onClick={() => onSelect(account)}
              className="flex w-full flex-col gap-1 rounded-md px-2 py-2 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium">{account.name}</span>
                {account.roles.map((role) => (
                  <Badge key={role} variant="outline">
                    {ROLE_LABELS[role]}
                  </Badge>
                ))}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {account.code} · {account.password}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        Pulsa una cuenta para rellenar el formulario.
      </p>
    </details>
  );
}
