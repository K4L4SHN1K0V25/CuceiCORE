"use client";

/**
 * Formulario de inicio de sesión.
 *
 * Flujo:
 *  1. El usuario captura su código (9 dígitos) y contraseña.
 *  2. Al enviar, `formAction` ejecuta la Server Action `login` en el servidor.
 *  3. Si las credenciales son válidas, el servidor crea la cookie y redirige;
 *     si no, devuelve un `LoginState` con errores que se muestran aquí.
 *
 * `useActionState` (React 19) conecta el formulario con la acción y expone
 * `isPending` mientras la petición está en curso.
 */
import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2, LogIn, TriangleAlert } from "lucide-react";

import { DemoAccounts, type DemoAccount } from "@/components/auth/demo-accounts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, type LoginState } from "@/lib/auth/actions";

interface LoginFormProps {
  /** Ruta a la que regresar tras iniciar sesión (viene de `?next=`). */
  next?: string;
  /** Cuentas de prueba a mostrar; si está vacío no se muestra el panel. */
  demoAccounts: DemoAccount[];
}

/** Estado inicial: sin errores. */
const INITIAL_STATE: LoginState = {};

/** Formulario controlado de código y contraseña, con el panel de cuentas de prueba debajo. */
export function LoginForm({ next, demoAccounts }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(login, INITIAL_STATE);

  // Campos controlados: permiten conservar lo escrito tras un error y
  // rellenarlos desde el panel de cuentas de prueba.
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const codeErrors = state.fieldErrors?.code;
  const passwordErrors = state.fieldErrors?.password;

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        {/* Campo oculto: la acción lo usa para saber a dónde redirigir */}
        {next && <input type="hidden" name="next" value={next} />}

        {/* Error general (credenciales incorrectas) */}
        {state.error && (
          <Alert variant="destructive">
            <TriangleAlert />
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}

        {/* --- Código --- */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Código</Label>
          <Input
            id="code"
            name="code"
            value={code}
            // Se descartan caracteres no numéricos mientras se escribe.
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 9))}
            placeholder="Ej. 219345678"
            inputMode="numeric" // Teclado numérico en móviles
            autoComplete="username" // Permite al gestor de contraseñas asociar la cuenta
            maxLength={9}
            required
            autoFocus
            className="h-10 font-mono tracking-widest"
            aria-invalid={codeErrors ? true : undefined}
            aria-describedby={codeErrors ? "code-error" : "code-hint"}
          />
          {codeErrors ? (
            <p id="code-error" className="text-xs text-destructive">
              {codeErrors[0]}
            </p>
          ) : (
            <p id="code-hint" className="text-xs text-muted-foreground">
              {/* Contador de dígitos capturados */}
              {code.length}/9 dígitos
            </p>
          )}
        </div>

        {/* --- Contraseña --- */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Contraseña</Label>
          {/* Contenedor relativo para colocar el botón de mostrar/ocultar dentro del campo */}
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="h-10 pr-10"
              aria-invalid={passwordErrors ? true : undefined}
              aria-describedby={passwordErrors ? "password-error" : undefined}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-1.5 -translate-y-1/2"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          {passwordErrors && (
            <p id="password-error" className="text-xs text-destructive">
              {passwordErrors[0]}
            </p>
          )}
        </div>

        {/* Botón de envío: se deshabilita y muestra un indicador mientras la acción está en curso */}
        <Button type="submit" size="lg" className="mt-2 h-10" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <LogIn />}
          {isPending ? "Verificando…" : "Iniciar sesión"}
        </Button>
      </form>

      {demoAccounts.length > 0 && (
        <DemoAccounts
          accounts={demoAccounts}
          // Al elegir una cuenta se rellenan ambos campos del formulario.
          onSelect={(account) => {
            setCode(account.code);
            setPassword(account.password);
          }}
        />
      )}
    </div>
  );
}
