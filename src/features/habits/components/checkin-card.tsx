"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { saveCheckin } from "../actions";

const MOODS = [
  { value: 1, emoji: "😫", label: "Muy mal" },
  { value: 2, emoji: "😕", label: "Mal" },
  { value: 3, emoji: "😐", label: "Normal" },
  { value: 4, emoji: "🙂", label: "Bien" },
  { value: 5, emoji: "😄", label: "Excelente" },
];

interface Checkin {
  mood: number | null;
  energy: number | null;
}

/** ¿Cómo te sentís? y energía: un toque cada uno. */
export function CheckinCard({ day, checkin, isToday }: { day: string; checkin: Checkin; isToday: boolean }) {
  const [state, apply] = useOptimistic(checkin, (current, patch: Partial<Checkin>) => ({ ...current, ...patch }));

  const save = (patch: Partial<Checkin>) =>
    startTransition(async () => {
      apply(patch);
      const result = await saveCheckin(day, patch);
      if (result.status === "error") toast.error(result.message);
    });

  return (
    <section className="space-y-4 rounded-3xl border bg-card p-4" aria-label="Ánimo y energía">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">¿Cómo te sentís {isToday ? "hoy" : "ese día"}?</h2>
        <div className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => save({ mood: state.mood === m.value ? null : m.value })}
              aria-pressed={state.mood === m.value}
              aria-label={m.label}
              className={cn(
                "flex h-12 items-center justify-center rounded-2xl text-2xl transition active:scale-90",
                state.mood === m.value ? "bg-primary/15 ring-2 ring-primary" : "bg-muted/60 grayscale-[40%]",
              )}
            >
              {m.emoji}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Energía</h2>
        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((level) => {
            const active = (state.energy ?? 0) >= level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => save({ energy: state.energy === level ? null : level })}
                aria-pressed={state.energy === level}
                aria-label={`Energía ${level} de 5`}
                className="flex h-10 items-end justify-center rounded-xl bg-muted/60 p-1.5 transition active:scale-90"
              >
                <span
                  className={cn("w-full rounded-md transition-colors", active ? "bg-status-good" : "bg-muted-foreground/20")}
                  style={{ height: `${30 + level * 14}%` }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
