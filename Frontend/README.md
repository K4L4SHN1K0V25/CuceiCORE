# CuceiCORE · Frontend

Frontend de CuceiCORE (Next.js 16 + App Router, TypeScript, Tailwind CSS v4, shadcn/ui sobre Base UI, íconos Lucide).
Las especificaciones y el roadmap están en el `CLAUDE.md` de la raíz del repositorio.

## Levantar con Docker (recomendado)

Desde la raíz del repositorio:

```bash
docker compose up --build -d                        # Producción → http://localhost:3000
docker compose --profile dev up --build frontend-dev # Desarrollo con hot reload
docker compose down                                  # Detener
docker compose restart frontend                      # Reinicia los datos simulados a su estado inicial
```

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

## Estructura

```
src/
├── app/
│   ├── (auth)/login/        # Pantalla de acceso (URL: /login)
│   ├── (dashboard)/alumno/  # Portal del alumno   (URL: /alumno)
│   ├── (dashboard)/profesor/# Portal del profesor (URL: /profesor)
│   ├── (dashboard)/admin/   # Portal administrativo (URL: /admin)
│   ├── layout.tsx           # Layout raíz (fuentes, metadatos, proveedores)
│   └── not-found.tsx        # 404 / módulo en desarrollo
├── components/
│   ├── layout/              # AppShell, sidebar, encabezado, menú de usuario
│   ├── shared/              # Indicadores, estados vacíos, insignias de estado
│   ├── student/             # Componentes del portal del alumno
│   └── ui/                  # Componentes de shadcn/ui
├── config/                  # Configuración del sitio y menús por rol
├── lib/
│   ├── auth/                # Sesión (JWT/cookie), DAL y Server Actions de login
│   ├── actions/             # Server Actions del portal (entregas, trámites)
│   ├── mock-db/             # Base de datos simulada en memoria del servidor
│   ├── academic.ts          # Cálculos académicos (promedios, estados, créditos)
│   ├── format.ts            # Formatos de fecha/número (zona America/Mexico_City)
│   └── routes.ts            # Rutas y reglas de acceso por rol
├── mocks/                   # Credenciales y semillas (malla, kardex, clases, LMS, trámites)
├── services/                # Lecturas server-only que arman los datos de cada página
├── proxy.ts                 # Protección de rutas antes de renderizar
└── types/                   # Tipos de dominio (roles, usuario, académico, LMS, trámites)
```

Los paréntesis en `(auth)` y `(dashboard)` son *route groups*: organizan carpetas sin afectar la URL.
