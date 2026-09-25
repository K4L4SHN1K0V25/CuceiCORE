/**
 * Plantillas de documentos que los profesores adjuntan a sus tareas.
 *
 * Son archivos de texto en Markdown generados al vuelo por la ruta
 * `/api/archivos/[id]`: el alumno los descarga, los llena y los entrega.
 */
import type { FileAttachment } from "@/types/lms";

interface TemplateFile extends FileAttachment {
  /** Contenido del archivo que se descarga. */
  content: string;
}

/** Crea una plantilla calculando su tamaño real en bytes (UTF-8). */
function template(id: string, name: string, content: string): TemplateFile {
  return {
    id,
    name,
    mimeType: "text/markdown",
    size: new TextEncoder().encode(content).length,
    content: content.trim() + "\n",
  };
}

/** Plantillas institucionales descargables, indexadas por id (el mismo que usa `/api/archivos/[id]`). */
export const TEMPLATE_FILES: Record<string, TemplateFile> = {
  "tpl-reporte-practica": template(
    "tpl-reporte-practica",
    "Plantilla_Reporte_de_Practica.md",
    `
# Reporte de práctica

**Universidad de Guadalajara · CUCEI**
**Materia:** _________________  **NRC:** ________  **Sección:** ____
**Alumno:** _________________  **Código:** _________
**Práctica n.º:** ____  **Fecha:** ____________

## 1. Objetivo
Describe qué se busca lograr con la práctica.

## 2. Marco teórico
Conceptos necesarios para comprender la práctica (máximo una cuartilla).

## 3. Desarrollo
Pasos realizados, código relevante y capturas de pantalla.

## 4. Resultados
Tablas, gráficas o salidas obtenidas.

## 5. Conclusiones
Qué aprendiste y qué dificultades encontraste.

## 6. Referencias
Formato APA 7.ª edición.
`,
  ),
  "tpl-propuesta-proyecto": template(
    "tpl-propuesta-proyecto",
    "Plantilla_Propuesta_de_Proyecto.md",
    `
# Propuesta de proyecto

**Equipo:** _________________
**Integrantes (nombre y código):**
1.
2.
3.

## Problema a resolver
## Objetivo general
## Objetivos específicos
## Alcance y limitaciones
## Tecnologías propuestas
## Cronograma (por semana)
| Semana | Actividad | Responsable |
|---|---|---|
|   |   |   |
`,
  ),
  "tpl-rubrica": template(
    "tpl-rubrica",
    "Rubrica_de_Evaluacion.md",
    `
# Rúbrica de evaluación

| Criterio | Excelente (100) | Suficiente (80) | Insuficiente (50) |
|---|---|---|---|
| Funcionalidad | Cumple todos los requisitos | Cumple la mayoría | Cumple pocos |
| Calidad del código | Legible y documentado | Legible | Difícil de seguir |
| Documentación | Completa y clara | Incompleta | Ausente |
| Presentación | Clara y dentro del tiempo | Clara pero excedida | Confusa |
`,
  ),
  "tpl-portada": template(
    "tpl-portada",
    "Portada_CUCEI.md",
    `
# UNIVERSIDAD DE GUADALAJARA
## Centro Universitario de Ciencias Exactas e Ingenierías

**División de Tecnologías para la Integración Ciber-Humana**
**Ingeniería en Computación**

**Materia:** _________________
**Profesor(a):** _________________
**Actividad:** _________________
**Alumno:** _________________
**Código:** _________________
**Fecha:** _________________
`,
  ),
};

/** Devuelve solo los metadatos de una plantilla (sin contenido) para adjuntarla a una tarea. */
export function templateAttachment(id: string): FileAttachment {
  const { name, size, mimeType } = TEMPLATE_FILES[id];
  return { id, name, size, mimeType };
}
