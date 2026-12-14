"use client";

import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/forms/confirm-delete";
import { Button } from "@/components/ui/button";

import { archiveHabit, deleteHabit } from "../actions";
import type { Habit } from "../model";
import { HabitFormSheet } from "./habit-form";

export function HabitDetailActions({ habit }: { habit: Habit }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const toggleArchive = () =>
    startTransition(async () => {
      const result = await archiveHabit(habit.id, !habit.is_archived);
      if (result.status === "success") toast.success(result.message);
      else toast.error(result.message);
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <HabitFormSheet
        habit={habit}
        trigger={
          <Button className="h-11 rounded-full px-5 text-base">
            <PencilIcon /> Editar
          </Button>
        }
      />
      <Button variant="outline" disabled={pending} onClick={toggleArchive} className="h-11 rounded-full px-4">
        {habit.is_archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
        {habit.is_archived ? "Reactivar" : "Archivar"}
      </Button>
      <ConfirmDelete
        title={`¿Eliminar "${habit.name}"?`}
        description="Se borra el hábito con todo su historial. Si solo quieres pausarlo, mejor archívalo."
        onConfirm={() => deleteHabit(habit.id)}
        onDeleted={() => router.push("/habitos")}
      />
    </div>
  );
}
