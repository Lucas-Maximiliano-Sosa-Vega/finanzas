"use client";

import { Loader2Icon, PlayIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { readableOn } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { startWorkout } from "../actions";

/** Empieza una sesión (rutina o libre) y abre el registro de series. */
export function StartWorkoutButton({
  routineId,
  label,
  color,
  variant = "solid",
  className,
}: {
  routineId: string | null;
  label: string;
  color?: string;
  variant?: "solid" | "soft";
  className?: string;
}) {
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const result = await startWorkout(routineId);
      if (result?.status === "error") toast.error(result.message);
    });

  return (
    <Button
      onClick={run}
      disabled={pending}
      variant={variant === "soft" ? "secondary" : "default"}
      className={cn("h-14 justify-start gap-3 rounded-2xl px-5 text-base", className)}
      style={variant === "solid" && color ? { backgroundColor: color, color: readableOn(color) } : undefined}
    >
      {pending ? <Loader2Icon className="size-5 animate-spin" /> : <PlayIcon className="size-5" />}
      <span className="truncate">{label}</span>
    </Button>
  );
}
