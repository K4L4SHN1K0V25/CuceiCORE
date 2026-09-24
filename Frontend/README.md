# CuceiCORE · Frontend

Frontend de CuceiCORE (Next.js 16 + App Router, TypeScript, Tailwind CSS v4, shadcn/ui sobre Base UI, íconos Lucide).
Las especificaciones y el roadmap están en el `CLAUDE.md` de la raíz del repositorio.

## Levantar con Docker (recomendado)

Desde la raíz del repositorio:

```bash
docker compose up --build -d                        # Producción → http://localhost:3000
docker compose --profile dev up --build frontend-dev # Desarrollo con hot reload
docker compose down                                  # Detener
```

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
│   └── ui/                  # Componentes de shadcn/ui
├── config/                  # Configuración del sitio y menús por rol
├── lib/                     # Utilidades y constantes de rutas
└── types/                   # Tipos de dominio (roles, etc.)
```

Los paréntesis en `(auth)` y `(dashboard)` son *route groups*: organizan carpetas sin afectar la URL.
