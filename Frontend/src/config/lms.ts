/**
 * Límites de las entregas del aula virtual.
 *
 * Se definen aquí (y no en el archivo de Server Actions) porque un archivo
 * `"use server"` solo puede exportar funciones asíncronas. Así los comparten
 * la validación del servidor y la validación previa del formulario en el cliente.
 */

/** Máximo de archivos por entrega. */
export const MAX_SUBMISSION_FILES = 5;

/** Tamaño máximo total de una entrega: 5 MB. Debe ser menor que `bodySizeLimit` en next.config.ts. */
export const MAX_SUBMISSION_BYTES = 5 * 1024 * 1024;
