/**
 * Credenciales estáticas de prueba (mock).
 *
 * Simulan la tabla de usuarios del sistema. `import "server-only"` provoca un
 * error de compilación si algún Client Component intenta importar este
 * archivo, garantizando que las contraseñas nunca se envíen al navegador.
 *
 * Todas las cuentas pertenecen a la carrera piloto (Ingeniería en Computación)
 * o a las áreas administrativas que la atienden.
 */
import "server-only";

import type { User } from "@/types/user";

/** Usuario mock: el DTO público más la contraseña en texto plano. */
export interface MockUserRecord extends User {
  password: string;
}

/** Las 5 cuentas de prueba: 2 alumnos, 1 profesor, 1 profesor-administrativo y 1 administrativo. */
export const MOCK_USERS: readonly MockUserRecord[] = [
  // ---------------------------------------------------------------- Alumnos
  {
    code: "219345678",
    password: "Alumno2024",
    name: "Ana Sofía Ramírez Torres",
    email: "cuceicore.ana.ramirez@gmail.com",
    roles: ["alumno"],
    department: "Ingeniería en Computación",
  },
  {
    code: "220456789",
    password: "Alumno2024",
    name: "Diego Hernández Castillo",
    email: "cuceicore.diego.hernandez@gmail.com",
    roles: ["alumno"],
    department: "Ingeniería en Computación",
  },

  // -------------------------------------------------------------- Profesores
  {
    code: "208765432",
    password: "Profesor2024",
    name: "Dra. María Elena Vázquez Ruiz",
    email: "cuceicore.maria.vazquez@gmail.com",
    roles: ["profesor"],
    department: "Departamento de Ciencias Computacionales",
  },

  // ------------------------------------------ Rol mixto: profesor + administrativo
  {
    code: "205123456",
    password: "Mixto2024",
    name: "Mtro. Jorge Luis Navarro Pérez",
    email: "cuceicore.jorge.navarro@gmail.com",
    // Rol principal: profesor. También puede entrar al portal administrativo.
    roles: ["profesor", "admin"],
    department: "Coordinación de Ingeniería en Computación",
  },

  // --------------------------------------------------------- Administrativos
  {
    code: "201987654",
    password: "Admin2024",
    name: "Lic. Laura Patricia Gómez Silva",
    email: "cuceicore.laura.gomez@gmail.com",
    roles: ["admin"],
    department: "Control Escolar",
  },
];

/**
 * Busca un usuario por código y contraseña. Devuelve el usuario sin la
 * contraseña (DTO) si ambos coinciden, o `null` en cualquier otro caso.
 *
 * @backend auth.login
 */
export function findUserByCredentials(code: string, password: string): User | null {
  const record = MOCK_USERS.find((u) => u.code === code && u.password === password);
  return record ? toPublicUser(record) : null;
}

/**
 * Busca un usuario por su código (usado para reconstruir el usuario a partir de la sesión).
 *
 * @backend auth.me
 */
export function findUserByCode(code: string): User | null {
  const record = MOCK_USERS.find((u) => u.code === code);
  return record ? toPublicUser(record) : null;
}

/**
 * Construye el DTO público copiando campo por campo. Se listan de forma
 * explícita (en vez de copiar todo y quitar la contraseña) para que un campo
 * sensible agregado en el futuro no se exponga por accidente.
 */
function toPublicUser(record: MockUserRecord): User {
  return {
    code: record.code,
    name: record.name,
    email: record.email,
    roles: record.roles,
    department: record.department,
  };
}
