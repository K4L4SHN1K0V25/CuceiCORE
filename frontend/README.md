# CuceiCORE · Frontend

Frontend de CuceiCORE (Next.js 16 + App Router, TypeScript, Tailwind CSS v4, shadcn/ui sobre Base UI, íconos Lucide).
La descripción general está en `docs/README.md`, las bases de diseño en `docs/PropuestaFRONTEND.md`
y el contrato con la API en `docs/PropuestaBACKEND.md`. Todos los datos salen de la API (FastAPI, carpeta `backend/`).

## Levantar con Docker (recomendado)

Desde la raíz del repositorio:

```bash
docker compose up --build -d                        # Base + API + frontend → http://localhost:3000
docker compose --profile dev up --build frontend-dev # Desarrollo con hot reload (usa la API del compose)
docker compose down                                  # Detener (los datos se conservan)
docker compose run --rm db-migrate python -m app.db.seed --reset   # Vuelve a los datos de prueba iniciales

# Prueba de los flujos completos entre portales (112 comprobaciones; parte de datos recién sembrados)
docker compose run --rm db-migrate python -m app.db.seed --reset
docker compose --profile test run --rm --build e2e
docker rmi cuceicore-frontend:e2e
```

`GET /api/health` informa el estado del servicio (Docker lo usa como healthcheck). Fuera de Docker
(`npm run dev`) el frontend usa la API en `http://localhost:8000` salvo que se defina `BACKEND_API_URL`.

## Datos de prueba

Viven en PostgreSQL: los carga el seed del backend (`backend/app/db/seed.py` a partir de
`backend/db/seed/mock-data.json`). El frontend no guarda datos propios.

## Cuentas de prueba

| Rol | Código | Contraseña | Nombre |
|---|---|---|---|
| Alumno | `219345678` | `Alumno2024` | Ana Sofía Ramírez Torres |
| Alumno | `220456789` | `Alumno2024` | Diego Hernández Castillo |
| Alumno | `226000123` | `Alumno2024` | Valeria Ortiz Guzmán (primer semestre) |
| Profesor | `208765432` | `Profesor2024` | Dra. María Elena Vázquez Ruiz |
| Profesor + Administrativo | `205123456` | `Mixto2024` | Mtro. Jorge Luis Navarro Pérez |
| Administrativo | `201987654` | `Admin2024` | Lic. Laura Patricia Gómez Silva |

Con los datos de demostración cargados, cada cuenta tiene otra contraseña: consulta `docs/cuentas-sistema-vivo.html`.

## Autenticación

1. `/login` envía el formulario a la Server Action `login` (`src/lib/auth/actions.ts`), que valida el formato con Zod y pide el token a `POST /auth/login` de la API.
2. La API devuelve un JWT HS256 de 8 h (firmado con `SESSION_SECRET`, el mismo del frontend); se guarda en la cookie `httpOnly` `cuceicore_session`.
3. `src/proxy.ts` verifica la firma en cada petición: sin sesión → `/login?next=…`; rol no permitido → dashboard propio.
4. Cada layout de rol vuelve a verificar con `requireRole()` (`src/lib/auth/dal.ts`), que consulta `GET /auth/me`: si la API rechaza el token (logout en otra pestaña, revocado), envía a `/login?expirada=1` y el proxy borra la cookie.

## Conexión con el backend

Cada servicio, Server Action y Route Handler llama a la API con `apiRequest` (`src/lib/api/client.ts`) y lleva la
etiqueta `@backend <endpoint>` con su endpoint del catálogo `src/lib/api/endpoints.ts`. El navegador nunca habla con
la API: las peticiones salen del servidor de Next.js con el token de la cookie. Detalle en `docs/PropuestaBACKEND.md`.

```bash
npm run backend:map      # valida que todas las funciones de datos tengan su etiqueta @backend
npm run backend:map:md   # imprime la tabla endpoint → funciones del frontend
npm run test:flujos      # prueba de flujos contra http://localhost:3000 (requiere node_modules locales)
npm run test:campus      # revisa los lugares del mapa y que cada aula de prueba lleve a un edificio (Node 22.18+)
```

## Mapa del campus

`/alumno/mapa` usa Leaflet con mapas de OpenStreetMap y `watchPosition` del navegador, que solo funciona en `localhost` o con HTTPS.
La ubicación se queda en el componente y no llega a la API. Los lugares y sus coordenadas están en `src/config/campus.ts`;
para agregar un edificio basta una línea ahí, y `placeFromRoom` relaciona cada aula (`Módulo X · Aula 1`) con su módulo.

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
│   ├── layout/              # Paleta de búsqueda, recorrido guiado, tema, avisos y menú de usuario
│   ├── portal/              # Estructura compartida de los portales y piezas visuales
│   ├── campus/              # Mapa del campus y enlaces "Cómo llegar"
│   ├── mail/                # Correo interno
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
├── services/                # Lecturas server-only: llaman a la API y devuelven las vistas de cada página
├── proxy.ts                 # Protección de rutas antes de renderizar
└── types/                   # Tipos de dominio (roles, usuario, académico, LMS, trámites, casos)
scripts/
├── backend-map.mjs          # Validación del mapa de conexión con el backend
├── campus-check.mjs         # Revisión de los datos del mapa del campus
└── e2e/flujos.mjs           # Prueba de flujos completos entre portales
```

Los paréntesis en `(auth)` y `(dashboard)` son *route groups*: organizan carpetas sin afectar la URL.
