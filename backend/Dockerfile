# =============================================================================
# Imagen de la API de CuceiCORE (FastAPI + uvicorn). Servicio `backend` de
# docker-compose. Las migraciones y el seed NO corren aquí: los aplica la
# tarea `db-migrate` (db/Dockerfile) antes de que arranque este servicio.
#
# Contexto de build: backend/
# Archivos excluidos: Dockerfile.dockerignore (junto a este Dockerfile).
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

# Código de la API (incluye app/db y app/models, que la API importa).
COPY app/ app/
# Contenido de las plantillas institucionales (storage_key 'plantillas/<nombre>').
COPY db/seed/plantillas/ plantillas/

# Usuario sin privilegios. /data/files es el volumen de archivos subidos: se
# crea aquí con su dueño para que Docker inicialice el volumen con ese permiso.
RUN useradd --create-home --uid 10001 api && mkdir -p /data/files && chown api /data/files
USER api
ENV FILES_DIR=/data/files     TEMPLATES_DIR=/app/plantillas

EXPOSE 8000

# Sano = /api/v1/health responde 200 (API arriba y PostgreSQL contestando).
# La imagen slim no trae curl; se usa Python.
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)"

# --proxy-headers: respeta X-Forwarded-For (IP real en core.login_attempts).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
