"use client";

/**
 * Botón para eliminar una actividad. Pide confirmación en un diálogo que
 * advierte cuántas entregas y calificaciones se perderán; al confirmar
 * ejecuta `deleteTask` y regresa al aula de la clase.
 */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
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
import { deleteTask } from "@/lib/actions/teacher";
import { safeAction } from "@/lib/safe-action";

interface DeleteTaskButtonProps {
  classId: string;
  taskId: string;
  title: string;
  /** Registros (entregas o calificaciones) que se borrarán con la actividad. */
  affected: number;
}

/** Botón + diálogo de confirmación. */
export function DeleteTaskButton({ classId, taskId, title, affected }: DeleteTaskButtonProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleConfirm = () => {
    startTransition(async () => {
      const result = await safeAction(() => deleteTask(classId, taskId));
      if (result.ok) {
        toast.success("Actividad eliminada.");
        setOpen(false);
        router.push(`/profesor/clases/${classId}?tab=trabajo`);
      } else if (result.error) {
        toast.error(result.error);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="text-destructive" />}>
        <Trash2 /> Eliminar
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Eliminar «{title}»?</DialogTitle>
          <DialogDescription>
            {affected > 0
              ? `Se borrarán también ${affected} ${affected === 1 ? "entrega o calificación" : "entregas y calificaciones"} de alumnos. `
              : ""}
            Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" />}
            Sí, eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
