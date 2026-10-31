"use client";

/**
 * Formulario de inicio de sesión (diseño estilo Apple, igual al mockup).
 *
 * Flujo:
 *  1. El usuario captura su código (9 dígitos) y contraseña.
 *  2. Al enviar, `formAction` ejecuta la Server Action `login` en el servidor.
 *  3. Si las credenciales son válidas, el servidor crea la cookie y redirige;
 *     si no, devuelve un `LoginState` con errores que se muestran aquí y el
 *     formulario se sacude (como la ventana de acceso de macOS).
 *
 * "Recordar código" guarda solo el código (nunca la contraseña) en este
 * navegador; al volver, el campo llega lleno y el foco va a la contraseña.
 * `useActionState` (React 19) conecta el formulario con la acción y expone
 * `isPending` mientras la petición está en curso.
 */
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Eye, EyeOff, Loader2, TriangleAlert } from "lucide-react";

import { login, type LoginState } from "@/lib/auth/actions";
import { cn } from "@/lib/utils";

interface LoginFormProps {
  /** Ruta a la que regresar tras iniciar sesión (viene de `?next=`). */
  next?: string;
}

/** Estado inicial: sin errores. */
const INITIAL_STATE: LoginState = {};

/** Clave de este navegador donde se recuerda el código. */
const REMEMBER_KEY = "cuceicore:codigo";

/** Campo relleno de 44px (gris suave, contorno finísimo, foco con anillo azul). */
const FIELD =
  "h-11 w-full rounded-[10px] border-0 bg-muted px-3.5 text-[15px] text-foreground shadow-[inset_0_0_0_0.5px_var(--input)] outline-none transition-shadow placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1.5px_var(--ring),0_0_0_4px_color-mix(in_srgb,var(--ring)_18%,transparent)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--destructive)]";

/** Código recordado en este navegador ("" si no hay o el almacenamiento está bloqueado). */
function readSavedCode(): string {
  try {
    const saved = localStorage.getItem(REMEMBER_KEY) ?? "";
    return /^\d{9}$/.test(saved) ? saved : "";
  } catch {
    return "";
  }
}

/** El código recordado no cambia mientras se ve la página: no hay a qué suscribirse. */
const noSubscribe = () => () => {};

/** Formulario controlado de código y contraseña. */
export function LoginForm({ next }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(login, INITIAL_STATE);

  // Campos controlados: permiten conservar lo escrito tras un error.
  // El código arranca con el recordado (en el servidor, vacío) hasta que el usuario escribe.
  const savedCode = useSyncExternalStore(noSubscribe, readSavedCode, () => "");
  const [typedCode, setCode] = useState<string | null>(null);
  const code = typedCode ?? savedCode;
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const codeErrors = state.fieldErrors?.code;
  const passwordErrors = state.fieldErrors?.password;

  // Si este navegador recordó un código, el foco pasa directo a la contraseña
  useEffect(() => {
    if (savedCode) passwordRef.current?.focus();
  }, [savedCode]);

  // Cada respuesta con error sacude el formulario (se reinicia la animación)
  useEffect(() => {
    const form = formRef.current;
    if (!form || !(state.error || codeErrors || passwordErrors)) return;
    form.classList.remove("st-shake");
    void form.offsetWidth; // fuerza el reflujo para poder repetir la animación
    form.classList.add("st-shake");
  }, [state, codeErrors, passwordErrors]);

  /** Antes de enviar: guarda u olvida el código según la casilla. */
  const rememberChoice = () => {
    try {
      if (remember && code.length === 9) localStorage.setItem(REMEMBER_KEY, code);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      // Sin almacenamiento disponible: no pasa nada
    }
  };

  return (
    <form ref={formRef} action={formAction} onSubmit={rememberChoice} className="flex flex-col gap-4" noValidate>
      {/* Campo oculto: la acción lo usa para saber a dónde redirigir */}
      {next && <input type="hidden" name="next" value={next} />}

      {/* Error general (credenciales incorrectas o cuenta bloqueada) */}
      {state.error && (
        <p role="alert" className="st-rise flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-[13px] text-destructive">
          <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
          {state.error}
        </p>
      )}

      {/* --- Código --- */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="code" className="text-[13px] font-medium text-foreground/80">
          Código
        </label>
        <input
          id="code"
          name="code"
          value={code}
          // Se descartan caracteres no numéricos mientras se escribe
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 9))}
          placeholder="9 dígitos"
          inputMode="numeric" // Teclado numérico en móviles
          autoComplete="username" // Permite al gestor de contraseñas asociar la cuenta
          maxLength={9}
          required
          autoFocus
          className={cn(FIELD, "tracking-[0.06em] tabular-nums")}
          aria-invalid={codeErrors ? true : undefined}
          aria-describedby={codeErrors ? "code-error" : "code-hint"}
        />
        {codeErrors ? (
          <p id="code-error" className="text-xs text-destructive">
            {codeErrors[0]}
          </p>
        ) : (
          <p id="code-hint" className="text-xs text-muted-foreground tabular-nums">
            {/* Contador de dígitos capturados */}
            {code.length}/9 dígitos
          </p>
        )}
      </div>

      {/* --- Contraseña --- */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-[13px] font-medium text-foreground/80">
          Contraseña
        </label>
        {/* Contenedor relativo para el botón de mostrar/ocultar dentro del campo */}
        <div className="relative">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className={cn(FIELD, "pr-11")}
            aria-invalid={passwordErrors ? true : undefined}
            aria-describedby={passwordErrors ? "password-error" : undefined}
          />
          <button
            type="button"
            className="st-press absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
        {passwordErrors && (
          <p id="password-error" className="text-xs text-destructive">
            {passwordErrors[0]}
          </p>
        )}
      </div>

      {/* --- Recordar código y ayuda --- */}
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <label className="flex cursor-pointer items-center gap-2 text-foreground/80">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-primary" />
          Recordar código
        </label>
        <button type="button" onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp} aria-controls="ayuda-nip" className="text-primary hover:underline">
          ¿Olvidaste tu NIP?
        </button>
      </div>
      {showHelp && (
        <p id="ayuda-nip" className="st-rise rounded-xl bg-primary/[0.07] px-3.5 py-3 text-[13px] leading-relaxed text-foreground/80">
          Acude a Control Escolar con una identificación para restablecerlo, o pídelo en Trámites → Aclaraciones → NIP de SIIAU si aún tienes acceso.
        </p>
      )}

      {/* Envío: se deshabilita y muestra un indicador mientras la acción está en curso */}
      <button
        type="submit"
        disabled={isPending}
        className="st-press mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60"
      >
        {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {isPending ? "Verificando…" : "Continuar"}
      </button>
    </form>
  );
}
