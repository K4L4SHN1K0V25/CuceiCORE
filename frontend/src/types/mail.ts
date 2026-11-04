/**
 * Correo interno simulado (`core.mails`): nada sale a internet.
 */

/** Un correo en la lista de una carpeta. */
export interface MailItem {
  id: string;
  /** `null` = lo envió el sistema (no se puede responder). */
  senderCode: string | null;
  sender: string;
  /** Nombres de los destinatarios. */
  recipients: string[];
  subject: string;
  preview: string;
  fileCount: number;
  createdAt: string;
  read: boolean;
}

/** Correo completo con el cuerpo y sus adjuntos. */
export interface MailDetail extends MailItem {
  body: string;
  files: { index: number; name: string }[];
}

/** Persona a la que se puede escribir. */
export interface MailPerson {
  code: string;
  name: string;
  email: string;
}
