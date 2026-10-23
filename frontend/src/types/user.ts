/**
 * Tipos del usuario autenticado.
 *
 * `User` es el objeto "seguro" (DTO) que devuelve la API (`GET /auth/me`) y se
 * entrega a los componentes: nunca incluye la contraseña (la API solo guarda su hash).
 */
import type { Role } from "@/types/roles";

/** Usuario autenticado tal como lo ven las páginas y componentes. */
export interface User {
  /** Código institucional de 9 dígitos; es el identificador único del usuario. */
  code: string;
  /** Nombre completo (con grado académico si aplica). */
  name: string;
  /** Correo Gmail administrativo asociado a la cuenta. */
  email: string;
  /**
   * Roles que posee el usuario. El primero es su rol principal: a su
   * dashboard se le envía al iniciar sesión. Un usuario con varios roles
   * (p. ej. profesor con permisos administrativos) puede entrar a cada portal.
   */
  roles: Role[];
  /** Área o carrera de adscripción, mostrada en el menú de usuario. */
  department: string;
}
