"use client";

import { ArrowDownIcon, ArrowUpIcon, CheckIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/forms/confirm-delete";
import { Chip } from "@/components/life/chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/lib/actions";
import { DAY_PRESETS, WEEKDAY_LETTER, WEEKDAY_NAME, readableOn } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import {
  addRoutineExercise,
  deleteRoutine,
  moveRoutineExercise,
  removeRoutineExercise,
  updateRoutine,
  updateRoutineExercise,
} from "../actions";
import { ROUTINE_COLORS, muscleEmoji, repsUnit } from "../library";
import type { Exercise, Routine } from "../queries";
import { ExercisePicker } from "./exercise-picker";
import { StartWorkoutButton } from "./start-workout";

type Patch =
  | { kind: "routine"; values: Partial<Pick<Routine, "name" | "days" | "color">> }
  | { kind: "target"; id: string; target_sets?: number; target_reps?: number }
  | { kind: "remove"; id: string };

export function RoutineEditor({ routine, exercises }: { routine: Routine; exercises: Exercise[] }) {
  const router = useRouter();
  const [state, apply] = useOptimistic(routine, (current, patch: Patch) => {
    if (patch.kind === "routine") return { ...current, ...patch.values };
    if (patch.kind === "remove") return { ...current, exercises: current.exercises.filter((e) => e.id !== patch.id) };
    return {
      ...current,
      exercises: current.exercises.map((e) =>
        e.id === patch.id
          ? { ...e, target_sets: patch.target_sets ?? e.target_sets, target_reps: patch.target_reps ?? e.target_reps }
          : e,
      ),
    };
  });
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(routine.name);
  const [pending, start] = useTransition();

  const run = (patch: Patch | null, action: () => Promise<ActionState>) =>
    startTransition(async () => {
      if (patch) apply(patch);
      const result = await action();
      if (result.status === "error") toast.error(result.message);
    });

  const toggleDay = (day: number) => {
    const days = state.days.includes(day) ? state.days.filter((d) => d !== day) : [...state.days, day].sort();
    run({ kind: "routine", values: { days } }, () => updateRoutine(routine.id, { days }));
  };

  const saveName = () => {
    setEditingName(false);
    if (name.trim() && name.trim() !== routine.name) {
      run({ kind: "routine", values: { name: name.trim() } }, () => updateRoutine(routine.id, { name: name.trim() }));
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        {editingName ? (
          <div className="flex gap-2">
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
              maxLength={60}
              className="h-12 text-lg md:text-lg"
              aria-label="Nombre de la rutina"
            />
            <Button onClick={saveName} className="h-12 px-4">
              <CheckIcon />
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setEditingName(true)} className="flex items-center gap-2 text-left">
            <span className="size-4 shrink-0 rounded-full" style={{ backgroundColor: state.color }} aria-hidden />
            <h1 className="text-2xl font-semibold tracking-tight">{state.name}</h1>
            <PencilIcon className="size-4 text-muted-foreground" aria-label="Cambiar nombre" />
          </button>
        )}

        <section className="space-y-2.5 rounded-3xl border bg-card p-4">
          <h2 className="text-sm font-medium">¿Qué días la haces?</h2>
          <div className="flex justify-between gap-1">
            {WEEKDAY_LETTER.map((letter, day) => (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                aria-pressed={state.days.includes(day)}
                aria-label={WEEKDAY_NAME[day]}
                className={cn(
                  "flex size-11 items-center justify-center rounded-full border text-sm font-semibold transition active:scale-90",
                  state.days.includes(day) ? "border-transparent" : "bg-background",
                )}
                style={state.days.includes(day) ? { backgroundColor: state.color, color: readableOn(state.color) } : undefined}
              >
                {letter}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {DAY_PRESETS.map((p) => (
              <Chip
                key={p.label}
                className="h-8 px-3 text-xs"
                onClick={() => run({ kind: "routine", values: { days: [...p.days] } }, () => updateRoutine(routine.id, { days: [...p.days] }))}
              >
                {p.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {ROUTINE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Color ${color}`}
                aria-pressed={state.color === color}
                onClick={() => run({ kind: "routine", values: { color } }, () => updateRoutine(routine.id, { color }))}
                className={cn("size-8 rounded-full", state.color === color && "ring-3 ring-foreground/70 ring-offset-2 ring-offset-card")}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </section>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Ejercicios ({state.exercises.length})</h2>
        <ol className="space-y-2.5">
          {state.exercises.map((re, index) => {
            const unit = repsUnit(re.exercise.name, re.exercise.muscle);
            return (
              <li key={re.id} className="space-y-3 rounded-3xl border bg-card p-4">
                <div className="flex items-center gap-3">
                  <span className="text-xl" aria-hidden>
                    {muscleEmoji(re.exercise.muscle)}
                  </span>
                  <p className="min-w-0 flex-1 text-base leading-tight font-semibold">{re.exercise.name}</p>
                  <div className="flex shrink-0">
                    <Button variant="ghost" size="icon" className="size-10" disabled={index === 0} onClick={() => run(null, () => moveRoutineExercise(re.id, -1))} aria-label="Subir">
                      <ArrowUpIcon />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-10" disabled={index === state.exercises.length - 1} onClick={() => run(null, () => moveRoutineExercise(re.id, 1))} aria-label="Bajar">
                      <ArrowDownIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10 text-danger hover:bg-danger-soft hover:text-danger"
                      onClick={() => run({ kind: "remove", id: re.id }, () => removeRoutineExercise(re.id))}
                      aria-label={`Quitar ${re.exercise.name}`}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <MiniStepper
                    label="Series"
                    value={re.target_sets}
                    min={1}
                    max={20}
                    step={1}
                    onChange={(v) => run({ kind: "target", id: re.id, target_sets: v }, () => updateRoutineExercise(re.id, { target_sets: v }))}
                  />
                  <MiniStepper
                    label={unit === "reps" ? "Reps" : unit}
                    value={re.target_reps}
                    min={1}
                    max={300}
                    step={unit === "seg" ? 5 : 1}
                    onChange={(v) => run({ kind: "target", id: re.id, target_reps: v }, () => updateRoutineExercise(re.id, { target_reps: v }))}
                  />
                </div>
              </li>
            );
          })}
        </ol>

        <ExercisePicker
          exercises={exercises}
          exclude={state.exercises.map((e) => e.exercise.id)}
          onPick={async (exercise) => {
            const result = await addRoutineExercise(routine.id, exercise.id);
            if (result.status === "error") toast.error(result.message);
            else toast.success(`${exercise.name} agregado`);
          }}
          trigger={
            <Button variant="outline" className="h-14 w-full rounded-2xl border-dashed text-base">
              <PlusIcon /> Agregar ejercicio
            </Button>
          }
        />
      </section>

      {state.exercises.length > 0 && <StartWorkoutButton routineId={routine.id} label={`Empezar ${state.name}`} color={state.color} className="w-full" />}

      <div className="flex justify-center border-t pt-4">
        <ConfirmDelete
          label="Eliminar rutina"
          title={`¿Eliminar "${state.name}"?`}
          description="Se borra la rutina. Tus entrenamientos y récords anteriores se conservan."
          onConfirm={() => deleteRoutine(routine.id)}
          onDeleted={() => start(() => router.push("/entrenamiento"))}
        />
        {pending && <span className="sr-only">Volviendo…</span>}
      </div>
    </div>
  );
}

function MiniStepper({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-1 rounded-2xl bg-muted/60 p-1" role="group" aria-label={label}>
      <button
        type="button"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className="flex size-10 items-center justify-center rounded-xl bg-background text-lg font-semibold active:scale-95 disabled:opacity-40"
        aria-label={`Menos ${label}`}
      >
        −
      </button>
      <span className="text-center">
        <span className="block text-lg leading-none font-semibold tabular-nums">{value}</span>
        <span className="text-[0.7rem] text-muted-foreground">{label}</span>
      </span>
      <button
        type="button"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className="flex size-10 items-center justify-center rounded-xl bg-background text-lg font-semibold active:scale-95 disabled:opacity-40"
        aria-label={`Más ${label}`}
      >
        +
      </button>
    </div>
  );
}
