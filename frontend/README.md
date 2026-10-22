# CuceiCORE · Frontend

Frontend de CuceiCORE (Next.js 16 + App Router, TypeScript, Tailwind CSS v4, shadcn/ui sobre Base UI, íconos Lucide).
Las especificaciones y el roadmap están en el `CLAUDE.md` de la raíz del repositorio; la bitácora técnica en `docs/CONTEXTO.md`
y el contrato para el backend en `docs/PropuestaBACKEND.md`.

## Levantar con Docker (recomendado)

Desde la raíz del repositorio:

```bash
docker compose up --build -d                        # Producción → http://localhost:3000
docker compose --profile dev up --build frontend-dev # Desarrollo con hot reload
docker compose down                                  # Detener (los datos se conservan)
docker compose down -v && docker compose up -d       # Borra los datos simulados y vuelve a sembrarlos

# Prueba de los flujos completos entre portales (52 comprobaciones; parte de datos iniciales)
docker compose down -v && docker compose up -d
docker compose --profile test run --rm --build e2e
```

`GET /api/health` informa el estado del servicio (Docker lo usa como healthcheck).

## Datos de prueba

- **Todos** los datos de prueba viven en `src/mocks/`: cuentas (`users.ts`), semillas (`data/`) y la base simulada
  (`db/`). Al conectar el backend, borrar esa carpeta elimina toda la información de prueba; cualquier función que
  aún dependa de ella deja de compilar, así que nada de prueba puede quedar oculto en el proyecto.
- En Docker, la base simulada se guarda en el volumen `mock-data` (`/app/data/mock-db.json`) después de cada cambio:
  clases, tareas, avisos, entregas y sus archivos, calificaciones, solicitudes, altas/bajas y casos sobreviven a
  `restart`, `down`/`up` y a reconstruir la imagen. Solo `docker compose down -v` los borra.
- Fuera de Docker (`npm run dev`), la base vive en memoria salvo que se defina `MOCK_DB_FILE=./data/mock-db.json`.

## Cuentas de prueba

Definidas en `src/mocks/users.ts`. El login también las muestra en el panel "Cuentas de prueba".

| Rol | Código | Contraseña | Nombre |
|---|---|---|---|
| Alumno | `219345678` | `Alumno2024` | Ana Sofía Ramírez Torres |
| Alumno | `220456789` | `Alumno2024` | Diego Hernández Castillo |
| Profesor | `208765432` | `Profesor2024` | Dra. María Elena Vázquez Ruiz |
| Profesor + Administrativo | `205123456` | `Mixto2024` | Mtro. Jorge Luis Navarro Pérez |
| Administrativo | `201987654` | `Admin2024` | Lic. Laura Patricia Gómez Silva |

## Autenticación

1. `/login` envía el formulario a la Server Action `login` (`src/lib/auth/actions.ts`), que valida con Zod y compara contra el mock.
2. Si es correcto, guarda un JWT firmado (HS256, 8 h) en la cookie `httpOnly` `cuceicore_session`.
3. `src/proxy.ts` revisa la cookie en cada petición: sin sesión → `/login?next=…`; rol no permitido → dashboard propio.
4. Cada layout de rol vuelve a verificar con `requireRole()` (`src/lib/auth/dal.ts`).

## Conexión con el backend

Los datos salen hoy de la base simulada (`src/mocks/db`). Cada función que la usa lleva la etiqueta
`@backend <endpoint>` con el endpoint equivalente del catálogo `src/lib/api/endpoints.ts`; el cliente HTTP listo para
usarse está en `src/lib/api/client.ts`. Detalle completo en `docs/PropuestaBACKEND.md`.

```bash
npm run backend:map      # valida que todas las funciones de datos tengan su etiqueta @backend
npm run backend:map:md   # imprime la tabla endpoint → funciones del frontend
npm run test:flujos      # prueba de flujos contra http://localhost:3000 (requiere node_modules locales)
```

## Estructura

```
src/
├── app/
│   ├── (auth)/login/        # Pantalla de acceso (URL: /login)
│   ├── (dashboard)/alumno/  # Portal del alumno   (URL: /alumno)
│   ├── (dashboard)/profesor/# Portal del profesor (URL: /profesor)
│   ├── (dashboard)/admin/   # Portal administrativo (URL: /admin)
│   ├── api/                 # Route Handlers: archivos, CSV de calificaciones, health
│   ├── layout.tsx           # Layout raíz (fuentes, metadatos, proveedores)
│   └── not-found.tsx        # 404 / módulo en desarrollo
├── components/
│   ├── layout/              # AppShell, sidebar, encabezado, menú de usuario
│   ├── shared/              # Indicadores, estados vacíos, insignias de estado, horario
│   ├── student/             # Componentes del portal del alumno
│   ├── teacher/             # Componentes del portal del profesor
│   ├── admin/               # Componentes del portal administrativo
│   └── ui/                  # Componentes de shadcn/ui
├── config/                  # Configuración del sitio, menús por rol y catálogos
├── lib/
│   ├── api/                 # Catálogo de endpoints y cliente HTTP del backend
│   ├── auth/                # Sesión (JWT/cookie), DAL y Server Actions de login
│   ├── actions/             # Server Actions de cada portal
│   ├── academic.ts          # Cálculos académicos (promedios, estados, créditos)
│   ├── format.ts            # Formatos de fecha/número (zona America/Mexico_City)
│   └── routes.ts            # Rutas y reglas de acceso por rol
├── mocks/                   # TODOS los datos de prueba: cuentas, semillas y base simulada (db/)
├── services/                # Lecturas server-only que arman los datos de cada página
├── proxy.ts                 # Protección de rutas antes de renderizar
└── types/                   # Tipos de dominio (roles, usuario, académico, LMS, trámites, casos)
scripts/
├── backend-map.mjs          # Validación del mapa de conexión con el backend
└── e2e/flujos.mjs           # Prueba de flujos completos entre portales
```

Los paréntesis en `(auth)` y `(dashboard)` son *route groups*: organizan carpetas sin afectar la URL.
