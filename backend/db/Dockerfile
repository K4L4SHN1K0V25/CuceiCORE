# =============================================================================
# Imagen de la tarea `db-migrate` (docker-compose): aplica las migraciones de
# Alembic y carga el seed de desarrollo. No es la imagen de la API (esa es
# backend/Dockerfile); solo lleva lo necesario para la base de datos.
#
# Contexto de build: backend/  (ver docker-compose.yml)
# Archivos excluidos: db/Dockerfile.dockerignore (BuildKit usa el .dockerignore
# que está junto al Dockerfile, así no se mezcla con el de la API).
# =============================================================================
FROM python:3.13-slim

# Sin .pyc ni buffer de salida (los logs aparecen al momento en `docker compose logs`).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencias primero: esta capa se reutiliza mientras requirements.txt no cambie.
COPY requirements.txt .
RUN pip install -r requirements.txt

# Solo el código de la base: configuración de Alembic, migraciones, modelos,
# conexión, seed y los datos exportados del mock.
COPY alembic.ini .
COPY migrations/ migrations/
COPY app/__init__.py app/
COPY app/db/ app/db/
COPY app/models/ app/models/
COPY db/seed/mock-data.json db/seed/

# Usuario sin privilegios.
RUN useradd --create-home --uid 10001 migrator
USER migrator

# 1) Lleva el esquema a la última versión (no hace nada si ya está al día).
# 2) Siembra los datos de prueba solo si la base está vacía (idempotente).
CMD ["sh", "-c", "alembic upgrade head && python -m app.db.seed"]
