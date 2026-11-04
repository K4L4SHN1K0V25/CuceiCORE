# Cómo levantar CuceiCORE

Todo corre en Docker: no hace falta instalar Node, Python ni PostgreSQL.

## Requisitos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado y abierto.
- Puertos libres: `3000` (app), `8000` (API), `5432` (PostgreSQL) y `5050` (pgAdmin).

## 1. Clonar el repositorio

```bash
git clone https://github.com/K4L4SHN1K0V25/CuceiCORE.git
cd CuceiCORE
```

## 2. Variables de entorno (opcional)

Sin `.env`, todo funciona con los valores por defecto. Para cambiar puertos o contraseñas:

```bash
cp .env.example .env
```

Si ya usas PostgreSQL en el puerto 5432, cambia `POSTGRES_PORT` en `.env`.

## 3. Levantar todo

```bash
docker compose up --build -d
```

Este comando construye las imágenes y arranca, en orden:

1. `db`: PostgreSQL 18.
2. `db-migrate`: aplica las migraciones y carga los datos de prueba; termina solo cuando acaba.
3. `backend`: la API FastAPI.
4. `frontend`: Next.js.
5. `pgadmin`: la consola de administración de la base.

La primera vez tarda unos minutos. Para ver el avance:

```bash
docker compose ps
docker compose logs -f frontend backend
```

## 4. Abrir la app

| Servicio | URL |
|---|---|
| Aplicación | http://localhost:3000 |
| API (documentación interactiva) | http://localhost:8000/docs |
| pgAdmin | http://localhost:5050 (`admin@cuceicore.dev` / `cuceicore-local`) |

## Cuentas de prueba

El inicio de sesión es con un código de 9 dígitos y una contraseña.

| Rol | Código | Contraseña |
|---|---|---|
| Alumna | 219345678 | Alumno2024 |
| Alumno | 220456789 | Alumno2024 |
| Alumna (primer semestre) | 226000123 | Alumno2024 |
| Profesora | 208765432 | Profesor2024 |
| Profesor + administrativo | 205123456 | Mixto2024 |
| Administrativa | 201987654 | Admin2024 |

Estas contraseñas son las del seed. Si cargas los datos de demostración (`backend/db/seed/sistema-vivo.sql`), como pasa en producción, estas cuentas cambian de contraseña; `seed --reset` las restaura.

## Comandos útiles

| Acción | Comando |
|---|---|
| Detener (los datos se conservan) | `docker compose down` |
| Volver a los datos de prueba iniciales | `docker compose run --rm db-migrate python -m app.db.seed --reset` |
| Reconstruir un servicio después de cambiar código | `docker compose up -d --build frontend` (o `backend`) y luego `docker image prune -f` |
| Modo desarrollo con recarga en caliente | `docker compose stop frontend` y luego `docker compose --profile dev up --build frontend-dev` |
| Borrar la base y empezar de cero | `docker compose rm -sf db` → `docker volume rm cuceicore_pg-data` → `docker compose up -d --build` |

## Problemas comunes

- **`port is already allocated`**: otro programa ocupa ese puerto. Ciérralo o cambia el puerto en `.env`.
- **La app no carga y `frontend` aparece como `waiting`**: el frontend espera a que la API esté sana. Revisa `docker compose logs backend db-migrate`.
- **Cambiaste las credenciales de PostgreSQL y ya no conecta**: esas credenciales solo se aplican al crear el volumen. Borra la base como se indica arriba.

## Desplegar en Vercel

`vercel.json` (en la raíz) declara dos servicios en un solo proyecto: `web` (Next.js, `frontend/`) y `api` (FastAPI, `backend/`), que recibe todo lo que va a `/api/v1`. Al arrancar en Vercel, la API aplica las migraciones y carga el seed si la base está vacía.

1. Importa el repo en Vercel con **Root Directory `./`** (no cambies nada en Build and Output Settings).
2. En **Environment Variables** agrega `SESSION_SECRET` con una cadena larga y aleatoria (la comparten front y API).
3. Despliega. Después, en **Storage → Create Database → Neon**, conéctala al proyecto: así se crea `DATABASE_URL`. Luego ve a **Deployments → Redeploy**.

En Vercel, los archivos subidos se guardan en `/tmp` y se pierden al reiniciarse la función. Para usar la app de verdad hay que pasarlos a Vercel Blob.

Más detalle del proyecto en [docs/README.md](docs/README.md).
