"use client";

import {
  CheckIcon,
  ChevronLeftIcon,
  FlagIcon,
  HistoryIcon,
  Loader2Icon,
  PlusIcon,
  RotateCcwIcon,
  TimerIcon,
  Trash2Icon,
  TrophyIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/forms/confirm-delete";
import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatShortDate } from "@/lib/format";
import { formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { addSet, deleteSet, deleteWorkout, finishWorkout, reopenWorkout, updateSet } from "../actions";
import { muscleEmoji, muscleLabel, repsUnit } from "../library";
import type { Exercise, SessionBlock, WorkoutSet } from "../queries";
import { ExercisePicker } from "./exercise-picker";

interface Workout {
  id: string;
  day: string;
  name: string;
  notes: string | null;
  started_at: string;
  finished_at: string | null;
}

const kg = (w: number) => (w === 0 ? "Peso corporal" : `${formatQty(w)} kg`);
const volumeOf = (sets: Pick<WorkoutSet, "weight" | "reps">[]) => sets.reduce((s, x) => s + x.weight * x.reps, 0);

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function WorkoutLogger({ workout, blocks, exercises }: { workout: Workout; blocks: SessionBlock[]; exercises: Exercise[] }) {
  const router = useRouter();
  const [extra, setExtra] = useState<Exercise[]>([]);
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [restSeconds, setRestSeconds] = useState(90);
  const [records, setRecords] = useState<Set<string>>(new Set());
  const finished = workout.finished_at !== null;

  const shown = [
    ...blocks,
    ...extra
      .filter((e) => !blocks.some((b) => b.exercise.id === e.id))
      .map((exercise): SessionBlock => ({ exercise, target: null, sets: [], previous: [], previousDay: null, bestBefore: 0 })),
  ];
  const allSets = blocks.flatMap((b) => b.sets);

  const onSetSaved = (block: SessionBlock, weight: number) => {
    if (!finished) setRest({ endsAt: Date.now() + restSeconds * 1000, total: restSeconds });
    if (weight > 0 && block.bestBefore > 0 && weight > block.bestBefore && !records.has(block.exercise.id)) {
      setRecords((r) => new Set(r).add(block.exercise.id));
      toast.success(`🏆 ¡Récord en ${block.exercise.name}: ${formatQty(weight)} kg!`);
    }
  };

  return (
    <div className={cn("space-y-5", rest && "pb-24")}>
      <header className="space-y-3">
        <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
          <Link href="/entrenamiento">
            <ChevronLeftIcon className="size-5" /> Entrenamiento
          </Link>
        </Button>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{workout.name}</h1>
            <p className="text-sm text-muted-foreground first-letter:uppercase">{formatShortDate(workout.day)}</p>
          </div>
          <SessionClock startedAt={workout.started_at} finishedAt={workout.finished_at} />
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Series" value={String(allSets.length)} />
          <Stat label="Ejercicios" value={String(new Set(allSets.map((s) => s.exercise_id)).size)} />
          <Stat label="Volumen" value={`${formatQty(Math.round(volumeOf(allSets)))} kg`} />
        </div>
      </header>

      {shown.length === 0 && (
        <p className="rounded-3xl border border-dashed p-6 text-center text-base text-muted-foreground">
          Agrega tu primer ejercicio para empezar a registrar series.
        </p>
      )}

      <ul className="space-y-4">
        {shown.map((block) => (
          <li key={block.exercise.id}>
            <ExerciseBlock block={block} workoutId={workout.id} onSaved={onSetSaved} isRecord={records.has(block.exercise.id)} />
          </li>
        ))}
      </ul>

      <ExercisePicker
        exercises={exercises}
        exclude={shown.map((b) => b.exercise.id)}
        onPick={(exercise) => setExtra((list) => [...list, exercise])}
        trigger={
          <Button variant="outline" className="h-14 w-full rounded-2xl border-dashed text-base">
            <PlusIcon /> Agregar ejercicio
          </Button>
        }
      />

      {finished ? (
        <FinishedActions workout={workout} onDeleted={() => router.push("/entrenamiento")} />
      ) : (
        <FinishSheet workout={workout} sets={allSets} onFinished={() => router.push("/entrenamiento")} />
      )}

      {rest && (
        <RestTimer
          rest={rest}
          seconds={restSeconds}
          onSeconds={(s) => {
            setRestSeconds(s);
            setRest({ endsAt: Date.now() + s * 1000, total: s });
          }}
          onAdd={(s) => setRest((r) => (r ? { endsAt: r.endsAt + s * 1000, total: r.total + s } : r))}
          onClose={() => setRest(null)}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card px-2 py-2.5">
      <p className="truncate text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function SessionClock({ startedAt, finishedAt }: { startedAt: string; finishedAt: string | null }) {
  const now = useNow(1000);
  const end = finishedAt ? new Date(finishedAt).getTime() : now;
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums",
        finishedAt ? "bg-success-soft text-success" : "bg-info-soft text-primary",
      )}
    >
      {finishedAt ? <CheckIcon className="size-4" /> : <TimerIcon className="size-4" />}
      {formatClock(end - new Date(startedAt).getTime())}
    </div>
  );
}

type OptimisticSet = WorkoutSet & { pending?: boolean };

function ExerciseBlock({
  block,
  workoutId,
  onSaved,
  isRecord,
}: {
  block: SessionBlock;
  workoutId: string;
  onSaved: (block: SessionBlock, weight: number) => void;
  isRecord: boolean;
}) {
  const { exercise, target, previous, previousDay } = block;
  const unit = repsUnit(exercise.name, exercise.muscle);
  const timed = unit !== "reps";
  const [sets, addOptimistic] = useOptimistic<OptimisticSet[], OptimisticSet>(block.sets, (list, set) => [...list, set]);
  const [editing, setEditing] = useState<string | null>(null);

  const last = sets.at(-1) ?? previous[sets.length] ?? previous.at(-1);
  const [weight, setWeight] = useState(last?.weight ?? (timed ? 0 : 20));
  const [reps, setReps] = useState(last?.reps ?? target?.reps ?? 10);

  const save = () => {
    const values = { weight: timed ? 0 : weight, reps };
    if (typeof navigator !== "undefined") navigator.vibrate?.(15);
    startTransition(async () => {
      addOptimistic({
        id: `tmp-${Date.now()}`,
        workout_id: workoutId,
        exercise_id: exercise.id,
        created_at: new Date().toISOString(),
        pending: true,
        ...values,
      });
      const result = await addSet(workoutId, exercise.id, values);
      if (result.status === "error") toast.error(result.message);
      else onSaved(block, values.weight);
    });
  };

  const targetDone = target && sets.length >= target.sets;

  return (
    <article className="space-y-3 rounded-3xl border bg-card p-4">
      <header className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-xl" aria-hidden>
          {muscleEmoji(exercise.muscle)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-tight font-semibold">
            <Link href={`/entrenamiento/ejercicio/${exercise.id}`} className="hover:underline">
              {exercise.name}
            </Link>
            {isRecord && <TrophyIcon className="ml-1.5 inline size-4 text-amber-500" aria-label="Récord" />}
          </h2>
          <p className="text-sm text-muted-foreground">
            {muscleLabel(exercise.muscle)}
            {target && ` · objetivo ${target.sets}×${target.reps}${timed ? ` ${unit}` : ""}`}
          </p>
        </div>
        {target && (
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
              targetDone ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
            )}
          >
            {sets.length}/{target.sets}
          </span>
        )}
      </header>

      {previous.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
          <HistoryIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {previousDay ? `${formatShortDate(previousDay)}: ` : "Última vez: "}
            {previous.map((p) => (timed ? `${p.reps} ${unit}` : `${p.weight === 0 ? "PC" : formatQty(p.weight)}×${p.reps}`)).join(" · ")}
          </span>
        </p>
      )}

      {sets.length > 0 && (
        <ol className="space-y-1.5">
          {sets.map((set, index) =>
            editing === set.id ? (
              <li key={set.id}>
                <SetEditor set={set} timed={timed} unit={unit} onClose={() => setEditing(null)} />
              </li>
            ) : (
              <li key={set.id}>
                <button
                  type="button"
                  disabled={set.pending}
                  onClick={() => setEditing(set.id)}
                  className="flex h-12 w-full items-center gap-3 rounded-2xl bg-success-soft/60 px-3 text-left transition active:scale-[0.99] disabled:opacity-70"
                >
                  <span className="flex size-7 items-center justify-center rounded-full bg-success text-xs font-bold text-white">
                    {set.pending ? <Loader2Icon className="size-3.5 animate-spin" /> : index + 1}
                  </span>
                  <span className="flex-1 text-base font-semibold tabular-nums">
                    {timed ? `${set.reps} ${unit}` : `${kg(set.weight)} × ${set.reps}`}
                  </span>
                  <span className="text-xs text-muted-foreground">editar</span>
                </button>
              </li>
            ),
          )}
        </ol>
      )}

      <div className="space-y-3 rounded-2xl border border-dashed p-3">
        {!timed && <Stepper label="Peso" value={weight} onChange={setWeight} step={2.5} max={999} unit="kg" format={(v) => (v === 0 ? "PC" : formatQty(v))} />}
        <Stepper label={unit === "reps" ? "Repeticiones" : unit === "min" ? "Minutos" : "Segundos"} value={reps} onChange={setReps} step={unit === "seg" ? 5 : 1} min={1} max={999} unit={unit} />
        <Button onClick={save} className="h-13 w-full rounded-2xl text-base">
          <CheckIcon /> Guardar serie {sets.length + 1}
        </Button>
      </div>
    </article>
  );
}

function SetEditor({ set, timed, unit, onClose }: { set: WorkoutSet; timed: boolean; unit: string; onClose: () => void }) {
  const [weight, setWeight] = useState(set.weight);
  const [reps, setReps] = useState(set.reps);
  const [pending, start] = useTransition();

  const run = (action: () => Promise<{ status: string; message?: string }>) =>
    start(async () => {
      const result = await action();
      if (result.status === "error") toast.error(result.message);
      onClose();
    });

  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary/40 p-3">
      {!timed && <Stepper label="Peso" value={weight} onChange={setWeight} step={2.5} max={999} unit="kg" format={(v) => (v === 0 ? "PC" : formatQty(v))} />}
      <Stepper label="Repeticiones" value={reps} onChange={setReps} step={1} min={1} max={999} unit={unit} />
      <div className="grid grid-cols-3 gap-2">
        <Button variant="ghost" disabled={pending} onClick={() => run(() => deleteSet(set.id))} className="h-11 text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2Icon /> Borrar
        </Button>
        <Button variant="outline" disabled={pending} onClick={onClose} className="h-11">
          <XIcon /> Cancelar
        </Button>
        <Button disabled={pending} onClick={() => run(() => updateSet(set.id, { weight: timed ? 0 : weight, reps }))} className="h-11">
          {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Guardar
        </Button>
      </div>
    </div>
  );
}

function RestTimer({
  rest,
  seconds,
  onSeconds,
  onAdd,
  onClose,
}: {
  rest: { endsAt: number; total: number };
  seconds: number;
  onSeconds: (s: number) => void;
  onAdd: (s: number) => void;
  onClose: () => void;
}) {
  const now = useNow(250);
  const left = rest.endsAt - now;
  const done = left <= 0;

  useEffect(() => {
    if (done && typeof navigator !== "undefined") navigator.vibrate?.([200, 100, 200]);
  }, [done]);

  return (
    <div
      role="timer"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-3xl border bg-popover p-3 shadow-xl md:bottom-6"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">{done ? "¡A la siguiente serie!" : "Descanso"}</p>
          <p className={cn("text-3xl font-semibold tabular-nums", done && "text-status-good")}>{done ? "00:00" : formatClock(left + 999)}</p>
        </div>
        <Button variant="secondary" className="h-11 rounded-full px-4" onClick={() => onAdd(15)}>
          +15 s
        </Button>
        <Button variant="ghost" size="icon" className="size-11 rounded-full" onClick={onClose} aria-label="Cerrar descanso">
          <XIcon className="size-5" />
        </Button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.max(0, Math.min(1, left / (rest.total * 1000))) * 100}%` }} />
      </div>
      <div className="mt-2 flex gap-1.5">
        {[60, 90, 120, 180].map((s) => (
          <Chip key={s} selected={seconds === s} onClick={() => onSeconds(s)} className="h-8 flex-1 px-2 text-xs">
            {s < 120 ? `${s} s` : `${s / 60} min`}
          </Chip>
        ))}
      </div>
    </div>
  );
}

const FINISH_NOTES = ["💪 Muy bien", "😮‍💨 Cansado", "🔥 Récord", "🤕 Molestia", "⏱️ Poco tiempo"];

function FinishSheet({ workout, sets, onFinished }: { workout: Workout; sets: WorkoutSet[]; onFinished: () => void }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(workout.notes ?? "");
  const [pending, start] = useTransition();
  const now = useNow(30_000);
  const minutes = Math.round((now - new Date(workout.started_at).getTime()) / 60000);

  const finish = () =>
    start(async () => {
      const result = await finishWorkout(workout.id, notes);
      if (result.status === "success") {
        toast.success(result.message);
        setOpen(false);
        onFinished();
      } else toast.error(result.message);
    });

  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      title="Terminar entrenamiento"
      trigger={
        <Button className="h-14 w-full rounded-2xl text-base" style={{ backgroundColor: "var(--success-solid)" }}>
          <FlagIcon /> Terminar entrenamiento
        </Button>
      }
    >
      <div className="space-y-5 pb-2">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Minutos" value={String(minutes)} />
          <Stat label="Series" value={String(sets.length)} />
          <Stat label="Volumen" value={`${formatQty(Math.round(volumeOf(sets)))} kg`} />
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">¿Cómo te fue?</h3>
          <div className="flex flex-wrap gap-2">
            {FINISH_NOTES.map((n) => (
              <Chip key={n} selected={notes.includes(n)} onClick={() => setNotes((v) => (v.includes(n) ? v.replace(n, "").replace(/ · $|^ · /, "").trim() : v ? `${v} · ${n}` : n))} className="h-9 px-3">
                {n}
              </Chip>
            ))}
          </div>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} placeholder="Nota opcional" className="text-base md:text-base" />
        </div>
        <Button onClick={finish} disabled={pending} className="h-13 w-full rounded-2xl text-base">
          {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Guardar y terminar
        </Button>
      </div>
    </BottomSheet>
  );
}

function FinishedActions({ workout, onDeleted }: { workout: Workout; onDeleted: () => void }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3 rounded-3xl border bg-card p-4">
      {workout.notes && <p className="text-base">📝 {workout.notes}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          disabled={pending}
          className="h-11 rounded-full"
          onClick={() =>
            start(async () => {
              const result = await reopenWorkout(workout.id);
              if (result.status === "error") toast.error(result.message);
            })
          }
        >
          <RotateCcwIcon /> Reabrir
        </Button>
        <ConfirmDelete
          title="¿Eliminar este entrenamiento?"
          description="Se borran todas sus series. Tus récords se recalculan."
          onConfirm={() => deleteWorkout(workout.id)}
          onDeleted={onDeleted}
        />
      </div>
    </div>
  );
}
