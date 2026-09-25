/**
 * Mensaje de error bajo un campo de formulario. Recibe la lista de errores
 * que devuelve una Server Action (`fieldErrors[campo]`) y muestra el primero.
 */
export function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-xs text-destructive">{messages[0]}</p>;
}
