"use client";

import { ArchiveRestoreIcon, ChevronDownIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { archiveHabit } from "../actions";
import type { Habit } from "../model";

export function ArchivedHabits({ habits }: { habits: Habit[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  if (habits.length === 0) return null;

  const restore = (id: string) =>
    startTransition(async () => {
      const result = await archiveHabit(id, false);
      if (result.status === "success") toast.success(result.message);
      else toast.error(result.message);
    });

  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-1 py-2 text-sm font-semibold text-muted-foreground"
      >
        Archivados ({habits.length})
        <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="divide-y rounded-3xl border bg-card">
          {habits.map((h) => (
            <li key={h.id} className="flex items-center gap-3 px-4 py-3">
              <span className="text-xl" aria-hidden>
                {h.emoji}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{h.name}</span>
              <Button variant="outline" disabled={pending} onClick={() => restore(h.id)} className="h-10 rounded-full">
                <ArchiveRestoreIcon /> Reactivar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
