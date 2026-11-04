"use client";

/**
 * Botón para cancelar una solicitud en estado "enviada".
 *
 * Pide confirmación en un diálogo antes de ejecutar la Server Action
 * `cancelRequest`, y notifica el resultado con un toast.
 */
import { useState, useTransition } from "react";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cancelRequest } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";

/** Botón + diálogo de confirmación. */
export function CancelRequestButton({ requestId }: { requestId: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  /** Ejecuta la cancelación y cierra el diálogo si tuvo éxito. */
  const handleConfirm = () => {
    startTransition(async () => {
      const result = await safeAction(() => cancelRequest(requestId));
      if (result.ok) {
        toast.success("Solicitud cancelada.");
        setOpen(false);
      } else if (result.error) {
        toast.error(result.error);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" />}>
        <XCircle /> Cancelar solicitud
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Cancelar la solicitud {requestId}?</DialogTitle>
          <DialogDescription>Esta acción no se puede deshacer. Si lo necesitas, podrás crear una nueva solicitud.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Volver</DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" />}
            Sí, cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
