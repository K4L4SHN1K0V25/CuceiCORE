# CuceiCORE · Bases de diseño del frontend

Fuente de verdad del diseño de la interfaz (`frontend/`). Quien toque la UI empieza aquí.

> **Cómo mantener este archivo.** Es un documento vivo, no una bitácora: si una regla cambia, se mejora o se descarta, **se edita en su lugar** (no se agrega otra más abajo que la contradiga). Las propuestas cambian de estado en su tabla (§8) en vez de reescribirse. Lo que ya está en el código no se copia aquí: se apunta al archivo. El historial queda en git.

---

## 1. Mapa: qué leer según lo que quieras hacer

| Quiero… | Lee / edita |
|---|---|
| Cambiar colores, radios, fuentes o animaciones globales | `frontend/src/app/globals.css` (temas `:root` claro, `.dark` oscuro y `.daltonismo`; `@utility`, keyframes) · fuentes en `frontend/src/app/layout.tsx` |
| Cambiar el selector de tema | `frontend/src/components/layout/theme-toggle.tsx` + `frontend/src/components/providers.tsx` (`themes`) |
| Ajustar un componente base (botón, diálogo, tabla, tabs…) | `frontend/src/components/ui/` (shadcn sobre Base UI) |
| Tocar la navegación (sidebar, barra inferior, Ctrl+K, menú) | `frontend/src/config/navigation.ts` (título, descripción y ayuda de cada sección) + `frontend/src/components/layout/` |
| Cambiar la ayuda "Qué puedes hacer aquí" | campo `help` de cada entrada en `frontend/src/config/navigation.ts` · recuadro en `frontend/src/components/layout/page-help.tsx` |
| Cambiar el tutorial (recorrido guiado y página Guía) | `frontend/src/config/guide.ts` · `frontend/src/components/layout/guided-tour.tsx` · `frontend/src/components/shared/role-guide.tsx` |
| Cambiar los avisos internos (inicio de cada portal, solo con sesión) | `frontend/src/config/notices.ts` · `frontend/src/components/shared/notice-board.tsx` |
| Cambiar las noticias públicas del login (carrusel) | `frontend/src/config/news.ts` · `frontend/src/components/auth/news-carousel.tsx` |
| Marca: logotipo y bienvenida | `frontend/src/components/brand/`, `frontend/src/app/(auth)/layout.tsx` |
| Colores de estado (trámites, casos, tareas) | `frontend/src/config/request-types.ts`, `frontend/src/config/cases.ts`, `frontend/src/components/shared/status-badges.tsx` (ícono por estado) |
| Colores por materia | `frontend/src/config/class-colors.ts` |
| Pantallas de cada portal | `frontend/src/app/(dashboard)/{alumno,profesor,admin}/` + `frontend/src/components/{student,teacher,admin}/` |
| Componentes compartidos (estado vacío, KPI, horario, línea de tiempo) | `frontend/src/components/shared/` |
| De dónde vienen los datos | `frontend/src/services/*.ts` → `frontend/src/lib/api/client.ts` (contrato en `docs/PropuestaBACKEND.md`) |
| Formato de fechas, números y moneda | `frontend/src/lib/format.ts` |
| Animar algo | §5 de este documento |
| Revisar calidad antes de cerrar | §7 de este documento |

---

## 2. Dirección

**"Plano técnico, juvenil."** Una herramienta de ingeniería hecha por y para estudiantes de CUCEI: precisa como un plano, con la energía de un campus.

- **Seria** en la estructura: líneas finas, alineación estricta, datos en mono, nada de adornos que no informen.
- **Juvenil** en el color y el tono: el color de cada materia es protagonista, títulos con carácter (Space Grotesk), microtextos directos y cercanos ("Te toca entregar hoy"), y un único momento de celebración bien hecho (el sello del león, §8).
- **UdeG** siempre: en tema oscuro los colores principales (azul marino y dorado como primario); en claro los secundarios (gris azulado y azul medio, con dorado suave como acento). Tema para daltonismo con paleta Okabe-Ito.
- **Fácil de entender** para todas las personas, incluidas quienes tienen TDAH, autismo o dificultades cognitivas: cada sección dice qué hay y qué se puede hacer, los estados llevan ícono y texto (nunca solo color), botones con texto, nada se mueve solo y siempre hay una Guía y un recorrido guiado. Se toma como referencia la claridad de las plataformas de entregas, sin copiar su diseño.
- **Modo de superficie: Operate.** La gente viene a hacer algo (entregar, calificar, resolver). La personalidad vive en los detalles, nunca a costa de encontrar la acción.

---

## 3. Fundamentos visuales

### Color (tokens en `globals.css`)
| Token | Uso | Regla |
|---|---|---|
| `primary` (azul UdeG) | Acción principal, enlaces, foco | Un botón primario por zona |
| `highlight` (dorado) | "Hoy / ahora", destino activo del sidebar, el león | No es decoración: si brilla, es porque es ahora |
| `destructive` (rojo) | Vencido, rechazado, en riesgo, borrar | **Solo** para lo que ya es un problema; un pendiente normal no es rojo |
| `sidebar` / bloques `.dark` | Marca (sidebar, login, bienvenida) | Ahí vive la retícula `.bg-blueprint` |
| Colores de materia | Identificar cada clase en clases, horario, inicio y armador de horario | Mismo color en todas las pantallas; en el aula tiñen la pestaña activa, las sesiones y las próximas entregas |
| Estado de la tarea (`TASK_STATUS`) | Insignias y encabezado de Fecha límite / Ponderación / Modalidad | Morado presencial, azul pendiente, verde entregada… |
| Rango de calificación (kardex) | Verde 90–100, azul 80–89, ámbar 60–79, rojo NA | Solo en el kardex; la leyenda va al pie |

- Estados con tinte: fondo `color-500/10–15` + texto `color-800` (claro) / `color-300` (oscuro). Con `-700` no se llega a AA en 12px.
- Contraste mínimo **AA**: 4.5:1 texto normal, 3:1 texto grande e íconos.

### Tipografía
- **Space Grotesk** (`font-heading`): títulos y cifras grandes.
- **Manrope** (`font-sans`): todo el texto.
- **IBM Plex Mono** (`font-mono`): solo códigos y folios (NRC, `TR-2026-…`, claves de materia, código de alumno). No para adornar.
- Cifras en tablas y KPI con `tabular-nums`.

### Superficies y forma
- Radio base 10px (`--radius`). Tarjetas con borde fino; la sombra solo para lo que flota (menús, diálogos).
- Íconos: `lucide-react`, 16px en línea, siempre con texto o `aria-label`.

---

## 4. Reglas de componentes y datos variables

- **Cuadrículas y flex con texto:** el hijo lleva `min-w-0`; las columnas de `<dl>` usan `grid-cols-[auto_minmax(0,1fr)]`.
- **Texto libre** (motivos, comentarios, correos, URLs): `[overflow-wrap:anywhere]`.
- **Todo `truncate`** lleva `title` con el valor completo.
- **Tablas en móvil:** la columna que identifica (alumno) es `sticky left-0` con tope de ancho; la columna de acción es `sticky right-0`. Los nombres pasan a dos líneas en vez de cortarse.
- **Plurales** con ternario (`1 alumno` / `2 alumnos`), nunca fijos.
- **Divisiones** protegidas contra 0 (`total ? a / total : 0`).
- **Toda lista** tiene `EmptyState` (`components/shared/empty-state.tsx`) con un mensaje que diga qué hacer.
- **Números** con el formato de `lib/format.ts` (es-MX), no `toFixed` a mano.

---

## 5. Movimiento

- **Propósito primero:** se anima para dar feedback (enviado, aprobado), mostrar relación espacial (un panel que entra) o marcar un cambio de estado. Si no cumple uno de esos, no se anima.
- **Duraciones:** 150–200 ms en controles; 200–300 ms en paneles y diálogos; nada de navegación por encima de 200 ms.
- **Curva de salida por defecto:** `cubic-bezier(0.23, 1, 0.32, 1)`; hojas/sheets `cubic-bezier(0.32, 0.72, 0, 1)`.
- **Solo `transform` y `opacity`.** Nada de animar `width`, `height` ni `filter` en bucle. Nada de `transition-all`.
- **Lo que no se anima:** Ctrl+K, contadores, barras que se llenan, indicadores deslizantes de navegación.
- **Movimiento reducido:** el bloque `@media (prefers-reduced-motion)` de `globals.css` anula duraciones **y retrasos**; el video del login se oculta.

---

## 6. Accesibilidad (piso, no meta)

- **Objetivos táctiles de 44px** en pantallas táctiles: los botones ya lo traen (`::after` con `pointer-coarse` en `components/ui/button.tsx`); los enlaces de texto en línea usan la utilidad `tap-target` de `globals.css`.
- **Foco visible** con `focus-visible:ring-3 ring-ring/50`; nunca `outline-none` sin reemplazo.
- El color nunca es la única señal: estados con texto, malla con etiqueta además del color.
- Enlace "Saltar al contenido", `aria-label` en botones de ícono, errores con `aria-invalid` + `aria-describedby`.

### Anti-patrones (no usar)
- Bordes laterales de color (`border-l-4`) como acento de tarjeta. Excepción aprobada por el usuario: franja del color de la materia en próximas entregas, "Materias inscritas", selección del armador y tarjetas del kardex.
- Ícono dentro de un cuadro teñido como cabecera de tarjeta.
- Fila de 4 KPI como inicio por defecto de cada pantalla.
- Saludo ("Hola, X") como título principal.
- Numeración decorativa `01 / 02 / 03` y palabra suelta resaltada en color en titulares.
- Rojo para algo que todavía no es un problema.

---

## 7. Verificación antes de cerrar un cambio de UI

1. En `frontend/`: `npx tsc --noEmit` y `npx eslint src`.
2. Playwright (instalado fuera del proyecto, `channel: "chrome"` para el video H.264): las 4 cuentas de `.env.example`, en 1440×900 y 390×844, tema claro y oscuro. Revisar scroll horizontal, desborde del encabezado, errores de consola, 404 y que la barra inferior no tape contenido.
3. Docker, solo el frontend: `docker compose up -d --build --no-deps frontend` y luego `docker image prune -f`.

---

## 8. Propuestas

Estados: **pendiente** · **en curso** · **hecha** · **descartada** (con motivo).

| # | Propuesta | Estado | Notas |
|---|---|---|---|
| P1 | **Malla como plano con prerrequisitos trazados** | pendiente | Elemento firma del producto. Al pasar el cursor o enfocar una materia de `alumno/malla`, se resaltan sus prerrequisitos y lo que desbloquea (líneas tipo plano sobre la retícula blueprint). Los datos ya existen ("Req: CC300"). Teclado: enfoque con Tab muestra lo mismo; móvil: tocar fija el resaltado. El estado no depende solo del color. |
| P2 | Inicio que responde "¿qué me toca hoy?" en lugar del saludo | pendiente | El título lleva el dato del día ("Viernes 23 · 1 entrega vencida"); el león pasa a estados vacíos o de logro. |
| P3 | Sello del león al entregar una tarea o aprobar un trámite | pendiente | Único momento de celebración; corto (≤400 ms), respeta movimiento reducido. |
| P4 | Rojo solo para lo vencido o en riesgo | pendiente | Tarjetas de clase y libreta hoy marcan todo; ver §3 Color. |
| P5 | Retirar los anti-patrones de §6 que siguen en el código | pendiente | `border-l-4` en malla y "ahora/siguiente" (las franjas de materia del aula, horario y kardex se quedan por decisión del usuario); íconos en cuadro en Trámites; numeración del login. |
| P6 | Movimiento más ágil | pendiente | Transición de página solo con opacidad 150 ms; stagger 300 ms con tope; brillo del león una sola vez; Ctrl+K sin animación. |
| P7 | Explicar bloqueos (ponderación sin espacio, motivo del rechazo) | pendiente | Mostrar el motivo del rechazo solo si la API ya lo envía. |
| P8 | Tablas como tarjetas apiladas en móvil | pendiente | Por ahora se resolvió con columnas fijas (§4); evaluar si sigue haciendo falta. |
