/**
 * Encabezado estándar de cada página interna (título + descripción + acciones).
 * Mantiene la misma jerarquía tipográfica en todos los módulos.
 */
interface PageHeaderProps {
  /** Título principal de la página (se renderiza como <h1>). */
  title: string;
  /** Texto breve bajo el título que explica el propósito de la página. */
  description?: string;
  /** Botones u otros elementos alineados a la derecha (opcional). */
  actions?: React.ReactNode;
}

/**
 * En móviles apila título y acciones verticalmente; desde `sm` los coloca
 * en una fila, con las acciones alineadas a la derecha.
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {/* Título más grande desde sm: jerarquía clara frente a los títulos de tarjeta */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
