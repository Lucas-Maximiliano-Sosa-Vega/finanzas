"use client";

import { Loader2Icon, PlusIcon, SearchIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { ensureExercise } from "../actions";
import { EXERCISE_LIBRARY, MUSCLES, muscleEmoji, type Muscle } from "../library";
import type { Exercise } from "../queries";

interface ExercisePickerProps {
  trigger: React.ReactNode;
  exercises: Exercise[];
  /** Ejercicios ya incluidos (se marcan). */
  exclude?: string[];
  onPick: (exercise: Exercise) => Promise<void> | void;
  title?: string;
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

export function ExercisePicker({ trigger, exercises, exclude = [], onPick, title = "Agregar ejercicio" }: ExercisePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const q = normalize(query.trim());
  const matches = (name: string, m: string) => (!q || normalize(name).includes(q)) && (!muscle || m === muscle);
  const mine = exercises.filter((e) => matches(e.name, e.muscle));
  const owned = new Set(exercises.map((e) => normalize(e.name)));
  const library = EXERCISE_LIBRARY.filter((e) => !owned.has(normalize(e.name)) && matches(e.name, e.muscle));
  const excluded = new Set(exclude);

  const pick = (name: string, m: string, existing?: Exercise) => {
    setBusy(name);
    startTransition(async () => {
      let exercise = existing;
      if (!exercise) {
        const result = await ensureExercise({ name, muscle: m });
        if (result.status !== "success" || !result.id) {
          toast.error(result.message);
          setBusy(null);
          return;
        }
        exercise = { id: result.id, name, muscle: m };
      }
      await onPick(exercise);
      setBusy(null);
      setOpen(false);
      setQuery("");
    });
  };

  const row = (key: string, name: string, m: string, existing?: Exercise) => (
    <li key={key}>
      <button
        type="button"
        disabled={pending || (existing && excluded.has(existing.id))}
        onClick={() => pick(name, m, existing)}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-muted disabled:opacity-50"
      >
        <span className="text-xl" aria-hidden>
          {muscleEmoji(m)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{name}</span>
          <span className="block text-xs text-muted-foreground">
            {MUSCLES.find((x) => x.value === m)?.label}
            {existing && excluded.has(existing.id) && " · ya agregado"}
          </span>
        </span>
        {busy === name ? <Loader2Icon className="size-5 animate-spin" /> : <PlusIcon className="size-5 text-muted-foreground" />}
      </button>
    </li>
  );

  return (
    <BottomSheet open={open} onOpenChange={setOpen} trigger={trigger} title={title}>
      <div className="space-y-4 pb-2">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar (opcional)"
            className="h-12 rounded-2xl pl-11 text-base md:text-base"
            aria-label="Buscar ejercicio"
          />
        </div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
          <Chip selected={muscle === null} onClick={() => setMuscle(null)} className="h-9 px-3">
            Todos
          </Chip>
          {MUSCLES.filter((m) => m.value !== "otro").map((m) => (
            <Chip key={m.value} selected={muscle === m.value} onClick={() => setMuscle(m.value)} className="h-9 px-3">
              {m.emoji} {m.label}
            </Chip>
          ))}
        </div>

        {q && !owned.has(q) && !EXERCISE_LIBRARY.some((e) => normalize(e.name) === q) && (
          <button
            type="button"
            disabled={pending}
            onClick={() => pick(query.trim(), muscle ?? "otro")}
            className={cn("flex h-14 w-full items-center gap-3 rounded-2xl border border-dashed px-4 text-left", pending && "opacity-50")}
          >
            <PlusIcon className="size-5 text-primary" />
            <span className="min-w-0 flex-1 truncate">
              Crear <strong>“{query.trim()}”</strong>
              {muscle ? ` · ${MUSCLES.find((m) => m.value === muscle)?.label}` : ""}
            </span>
          </button>
        )}

        {mine.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="px-1 text-sm font-semibold text-muted-foreground">Tus ejercicios</h3>
            <ul className="divide-y overflow-hidden rounded-2xl border">{mine.map((e) => row(e.id, e.name, e.muscle, e))}</ul>
          </section>
        )}
        {library.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="px-1 text-sm font-semibold text-muted-foreground">Biblioteca</h3>
            <ul className="divide-y overflow-hidden rounded-2xl border">{library.map((e) => row(e.name, e.name, e.muscle))}</ul>
          </section>
        )}
      </div>
    </BottomSheet>
  );
}
