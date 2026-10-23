-- =============================================================================
-- Script de inicialización de PostgreSQL para CuceiCORE.
--
-- Docker ejecuta los archivos de esta carpeta (en orden alfabético) SOLO la
-- primera vez que se crea el volumen `pg-data`. La base `cuceicore` ya la crea
-- la imagen a partir de POSTGRES_DB; aquí solo van las extensiones.
--
-- Los esquemas (core, acad, lms, adm), tablas, funciones, triggers y vistas
-- NO se crean aquí: los crea Alembic (servicio `db-migrate`, backend/migrations).
-- Diseño completo: docs/PropuestaBASEDATOS.md.
--
-- Para volver a ejecutarlo hay que borrar el volumen (se pierden los datos):
--   docker compose rm -sf db && docker volume rm cuceicore_pg-data
--   docker compose up -d --build db pgadmin
-- =============================================================================

-- Funciones criptográficas (digest, hashes) para tareas administrativas.
-- gen_random_uuid() ya es nativa desde PostgreSQL 13.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Búsquedas sin distinguir acentos (p. ej. nombres de alumnos o materias).
CREATE EXTENSION IF NOT EXISTS unaccent;
