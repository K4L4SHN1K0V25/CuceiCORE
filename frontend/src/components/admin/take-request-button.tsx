"use client";

/**
 * Botón "Tomar" de una solicitud en estado "enviada".
 *
 * Llama a la Server Action `takeRequest` (enviada → en revisión) y confirma
 * con un toast. Se usa en la bandeja y en el detalle de la solicitud.
 */
import { useTransition } from "react";
import { Hand, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { takeRequest } from "@/lib/actions/admin";

interface TakeRequestButtonProps {
  requestId: string;
  size?: "sm" | "default";
  variant?: "default" | "outline";
}

/** Toma la solicitud para revisarla. */
export function TakeRequestButton({ requestId, size = "default", variant = "default" }: TakeRequestButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    startTransition(async () => {
      const result = await takeRequest(requestId);
      if (result.ok) toast.success(result.message ?? "Solicitud en revisión.");
      else if (result.error) toast.error(result.error);
    });
  };

  return (
    <Button size={size} variant={variant} onClick={handleClick} disabled={isPending}>
      {isPending ? <Loader2 className="animate-spin" /> : <Hand />}
      Tomar
    </Button>
  );
}
