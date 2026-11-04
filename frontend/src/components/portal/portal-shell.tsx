/**
 * Estructura de los portales con diseño estilo Apple (alumno y administrativo).
 *
 *   ┌────────────┬─────────────────────────────────────┐
 *   │  Sidebar   │ (Barra opcional: búsqueda · fecha)  │  ← material translúcido
 *   │ (material) ├─────────────────────────────────────┤
 *   │  · nav     │ Contenido (entra con resorte en     │
 *   │  · usuario │ cada navegación)                    │
 *   └────────────┴─────────────────────────────────────┘
 *   Móvil: botón de menú, marca, búsqueda y cuenta arriba; pestañas iOS abajo.
 *
 * Sin barra superior de escritorio (`topBar` ausente), la búsqueda va como
 * campo en el sidebar y el tema y la campana de avisos junto a la tarjeta del usuario.
 * `data-portal` activa los tokens del sistema visual en globals.css.
 */
import { LionMark } from "@/components/brand/lion-mark";
import { CommandPalette } from "@/components/layout/command-palette";
import { GuidedTour } from "@/components/layout/guided-tour";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { PortalMobileMenu } from "@/components/portal/portal-mobile-menu";
import { PortalNav, type NavShortcut } from "@/components/portal/portal-nav";
import { PortalPageTransition } from "@/components/portal/portal-page-transition";
import { PortalTabBar } from "@/components/portal/portal-tab-bar";
import { cn, getInitials } from "@/lib/utils";
import { getNotifications } from "@/services/notifications";
import { getRequestCatalog } from "@/services/student";
import type { Role } from "@/types/roles";
import type { User } from "@/types/user";

interface PortalShellProps {
  role: Role;
  user: User;
  /** Contador por ruta del menú. */
  badges?: Record<string, number>;
  /** Sección extra de accesos del menú. */
  extra?: { label: string; items: NavShortcut[] };
  /** Segunda línea de la tarjeta del usuario (código, área…). */
  userDetail: string;
  /** Color del avatar de la tarjeta del usuario. */
  avatarClassName?: string;
  /** Texto de la barra superior de escritorio (fecha); sin él no hay barra en escritorio. */
  topBar?: string;
  /** Ancho máximo del contenido; `full` para vistas divididas (bandejas). */
  width?: "page" | "full";
  children: React.ReactNode;
}

/** Marca: león sobre cuadro marino y el nombre del sistema. */
function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-[30px] items-center justify-center rounded-lg bg-[#0b1e3f]">
        <LionMark className="size-5" />
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em]">CuceiCORE</span>
    </span>
  );
}

/** Campo de búsqueda relleno (abre la paleta Ctrl+K). */
const SEARCH_FIELD =
  "h-8 rounded-[9px] border-0 bg-foreground/[0.06] px-2.5 text-[13px] font-normal shadow-none hover:bg-foreground/[0.09] dark:bg-white/[0.07]";

export async function PortalShell({ role, user, badges, extra, userDetail, avatarClassName = "bg-primary text-primary-foreground", topBar, width = "page", children }: PortalShellProps) {
  const notifications = await getNotifications();
  // El contador del correo es igual en los tres portales (la ruta base coincide con el rol).
  const nav = { role, badges: { ...badges, [`/${role}/correo`]: notifications.mailUnread }, extra };
  // Trámites habilitados, para buscarlos con Ctrl+K (solo quien tiene rol de alumno).
  const requestTypes = user.roles.includes("alumno") ? Object.values(await getRequestCatalog()).filter((t) => t.isEnabled).map(({ type, title }) => ({ type, title })) : [];

  return (
    <div data-portal={role} className="flex min-h-svh bg-background text-foreground">
      {/* Enlace oculto para saltar el menú con el teclado */}
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>

      {/* ---------- Sidebar de escritorio ---------- */}
      <aside
        data-tour="menu"
        className={cn(
          "st-material sticky top-0 hidden h-svh shrink-0 flex-col border-r border-border bg-[var(--st-sidebar)] px-3 pt-3.5 pb-3 lg:flex print:hidden",
          topBar ? "w-[244px]" : "w-[220px]",
        )}
      >
        <div className="px-2.5 pt-1 pb-2">
          <Brand />
        </div>
        {/* Sin barra superior, la búsqueda vive aquí */}
        {!topBar && (
          <div className="px-0.5 pb-1 [&>button]:w-full">
            <CommandPalette roles={user.roles} requestTypes={requestTypes} triggerClassName={cn(SEARCH_FIELD, "w-full")} />
          </div>
        )}
        <div className="-mx-1 flex-1 overflow-y-auto px-1 pb-4">
          <PortalNav {...nav} />
        </div>
        {/* Tarjeta del usuario: abre el menú de cuenta; sin barra superior, el tema va a su lado */}
        <div className="flex items-center gap-1">
          <UserMenu
            user={user}
            activeRole={role}
            side="top"
            triggerClassName="st-press min-w-0 flex-1 gap-2.5 rounded-xl bg-card/60 p-2.5 text-left hover:bg-card"
          >
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold", avatarClassName)}>
              {getInitials(user.name)}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[13px] font-semibold">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground tabular-nums">{userDetail}</span>
            </span>
          </UserMenu>
          {!topBar && (
            <>
              <NotificationBell notifications={notifications} />
              <span className="shrink-0 [&_button]:size-9 [&_button]:px-0 [&_button>span]:sr-only">
                <ThemeToggle />
              </span>
            </>
          )}
        </div>
      </aside>

      {/* ---------- Columna principal ---------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "st-material sticky top-0 z-30 flex h-14 items-center gap-2 bg-[var(--st-bar)] px-4 sm:px-8 print:hidden",
            !topBar && "border-b border-border lg:hidden",
          )}
        >
          <PortalMobileMenu {...nav} />
          <span className="lg:hidden">
            <Brand />
          </span>
          {/* Búsqueda (Ctrl+K): campo a la izquierda en escritorio, ícono en móvil */}
          <div className="ml-auto md:ml-0">
            <CommandPalette roles={user.roles} requestTypes={requestTypes} triggerClassName={cn(SEARCH_FIELD, "w-72")} />
          </div>
          {topBar && <p className="ml-auto hidden text-[13px] text-muted-foreground first-letter:uppercase md:block">{topBar}</p>}
          {/* Sin barra superior, en escritorio la campana va junto a la tarjeta del usuario (esta barra se oculta) */}
          <span className={cn(!topBar && "ml-auto md:ml-0")}>
            <NotificationBell notifications={notifications} />
          </span>
          <span>
            <ThemeToggle />
          </span>
          {/* En móvil no hay sidebar: el avatar da acceso a la cuenta */}
          <span className="lg:hidden">
            <UserMenu user={user} activeRole={role} />
          </span>
        </header>

        {/* pb-32 en móvil: espacio para que la barra de pestañas no tape el final */}
        <main id="contenido" tabIndex={-1} className="flex-1 px-4 pt-6 pb-32 outline-none sm:px-8 lg:pb-12 print:p-0">
          <div className={cn("mx-auto w-full", width === "page" ? "max-w-[72rem]" : "max-w-none")}>
            <PortalPageTransition>{children}</PortalPageTransition>
          </div>
        </main>

        <PortalTabBar role={role} />
        {/* Recorrido guiado: la primera vez en el inicio, o desde Guía / menú de cuenta */}
        <GuidedTour role={role} />
      </div>
    </div>
  );
}
