"use client";

import {
  ArrowRightIcon,
  CheckIcon,
  ChevronLeftIcon,
  DumbbellIcon,
  FlagIcon,
  FlameIcon,
  HistoryIcon,
  Loader2Icon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  TimerIcon,
  Trash2Icon,
  TrophyIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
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
import { estimate1RM, muscleEmoji, muscleLabel, repsUnit } from "../library";
import type { Exercise, SessionBlock, WorkoutSet } from "../queries";
import { ExercisePicker } from "./exercise-picker";
import { PlateCalculator } from "./plate-calculator";

interface Workout {
  id: string;
  day: string;
  name: string;
  notes: string | null;
  started_at: string;
  finished_at: string | null;
}

const kg = (w: number) => (w === 0 ? "Peso corporal" : `${formatQty(w)} kg`);
const volumeOf = (sets: Pick<WorkoutSet, "weight" | "reps" | "is_warmup">[]) =>
  sets.reduce((s, x) => (x.is_warmup ? s : s + x.weight * x.reps), 0);
/** Ejercicios que no se cargan con discos en una barra. */
const NO_PLATES = /mancuerna|polea|máquina|maquina|pec deck|jalón|jalon|cruce|curl en|face pull|aperturas|elevaciones|prensa|pájaros|pajaros|flexiones|dominadas|fondos/i;
const REST_KEY = "finaveg.rest";
const REST_OPTIONS = [60, 90, 120, 180];
const readRest = () => {
  try {
    const v = Number(window.localStorage.getItem(REST_KEY));
    return REST_OPTIONS.includes(v) ? v : 90;
  } catch {
    return 90;
  }
};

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
  const [restSeconds, setRestSeconds] = useState(() => (typeof window === "undefined" ? 90 : readRest()));
  const [records, setRecords] = useState<Set<string>>(new Set());
  const finished = workout.finished_at !== null;

  const shown = [
    ...blocks,
    ...extra
      .filter((e) => !blocks.some((b) => b.exercise.id === e.id))
      .map((exercise): SessionBlock => ({ exercise, target: null, sets: [], previous: [], previousDay: null, bestBefore: 0 })),
  ];
  const allSets = blocks.flatMap((b) => b.sets);
  const working = allSets.filter((s) => !s.is_warmup);

  const isComplete = (b: SessionBlock) => (b.target ? b.sets.filter((s) => !s.is_warmup).length >= b.target.sets : false);
  const firstPending = shown.findIndex((b) => !isComplete(b));
  const [picked, setPicked] = useState<string | null>(null);
  const activeIndex = Math.max(0, picked ? shown.findIndex((b) => b.exercise.id === picked) : firstPending === -1 ? 0 : firstPending);
  const active = shown[activeIndex];
  const go = (index: number) => {
    const target = shown[index];
    if (target) setPicked(target.exercise.id);
  };

  const touch = useRef<{ x: number; y: number } | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeIndex]);

  const onSetSaved = (block: SessionBlock, weight: number, warmup: boolean) => {
    if (!finished) {
      const seconds = warmup ? 45 : restSeconds;
      setRest({ endsAt: Date.now() + seconds * 1000, total: seconds });
    }
    if (!warmup && weight > 0 && block.bestBefore > 0 && weight > block.bestBefore && !records.has(block.exercise.id)) {
      setRecords((r) => new Set(r).add(block.exercise.id));
      toast.success(`🏆 ¡Récord en ${block.exercise.name}: ${formatQty(weight)} kg!`);
    }
  };

  const changeRest = (s: number) => {
    setRestSeconds(s);
    setRest({ endsAt: Date.now() + s * 1000, total: s });
    try {
      window.localStorage.setItem(REST_KEY, String(s));
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
  };

  const doneCount = shown.filter(isComplete).length;
  const planned = shown.filter((b) => b.target).length;

  return (
    <div className={cn("space-y-4", rest && "pb-28")}>
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
            <Link href="/entrenamiento">
              <ChevronLeftIcon className="size-5" /> Salir
            </Link>
          </Button>
          <SessionClock startedAt={workout.started_at} finishedAt={workout.finished_at} />
        </div>
        <div>
          <h1 className="truncate text-2xl font-semibold tracking-tight">{workout.name}</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{formatShortDate(workout.day)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Series" value={String(working.length)} />
          <Stat label="Volumen" value={`${formatQty(Math.round(volumeOf(allSets)))} kg`} />
          <Stat label={planned > 0 ? "Ejercicios" : "Hechos"} value={planned > 0 ? `${doneCount}/${planned}` : String(new Set(working.map((s) => s.exercise_id)).size)} />
        </div>
      </header>

      {shown.length > 0 && (
        <div ref={navRef} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Ejercicios">
          {shown.map((b, i) => {
            const count = b.sets.filter((s) => !s.is_warmup).length;
            const complete = isComplete(b);
            return (
              <button
                key={b.exercise.id}
                type="button"
                role="tab"
                aria-selected={i === activeIndex}
                aria-current={i === activeIndex}
                onClick={() => go(i)}
                className={cn(
                  "flex h-12 shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-sm font-medium transition active:scale-[0.97]",
                  i === activeIndex ? "border-primary bg-primary text-primary-foreground" : complete ? "border-transparent bg-success-soft text-success" : "bg-card",
                )}
              >
                <span aria-hidden>{complete ? "✓" : muscleEmoji(b.exercise.muscle)}</span>
                <span className="max-w-28 truncate">{b.exercise.name}</span>
                <span className="text-xs tabular-nums opacity-75">{b.target ? `${count}/${b.target.sets}` : count}</span>
              </button>
            );
          })}
        </div>
      )}

      {shown.length === 0 && (
        <div className="space-y-3 rounded-3xl border border-dashed p-8 text-center">
          <DumbbellIcon className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <p className="text-base text-muted-foreground">Agrega tu primer ejercicio para empezar a registrar series.</p>
        </div>
      )}

      {active && (
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            touch.current = t ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            const end = e.changedTouches[0];
            touch.current = null;
            if (!start || !end) return;
            const dx = end.clientX - start.x;
            const dy = end.clientY - start.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(activeIndex + (dx < 0 ? 1 : -1));
          }}
        >
          <ExerciseBlock
            key={active.exercise.id}
            block={active}
            workoutId={workout.id}
            onSaved={onSetSaved}
            isRecord={records.has(active.exercise.id)}
            locked={finished}
            next={shown[activeIndex + 1]?.exercise.name ?? null}
            onNext={() => go(activeIndex + 1)}
          />
        </div>
      )}

      <ExercisePicker
        exercises={exercises}
        exclude={shown.map((b) => b.exercise.id)}
        onPick={(exercise) => {
          setExtra((list) => [...list, exercise]);
          setPicked(exercise.id);
        }}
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
          onSeconds={changeRest}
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

/** Sugerencia de progresión: si cumpliste todas las repeticiones objetivo, sube la carga. */
function suggestion(block: SessionBlock, timed: boolean): { weight: number; reason: string } | null {
  const { previous, target } = block;
  if (timed || previous.length === 0) return null;
  const top = Math.max(...previous.map((p) => p.weight));
  if (top === 0) return null;
  const goal = target?.reps ?? 0;
  const hitAll = goal > 0 && previous.length >= (target?.sets ?? 1) && previous.every((p) => p.reps >= goal);
  return hitAll
    ? { weight: top + 2.5, reason: `Cumpliste ${target?.sets}×${goal} con ${formatQty(top)} kg: sube 2,5 kg` }
    : { weight: top, reason: goal > 0 ? `Mantén ${formatQty(top)} kg hasta llegar a ${goal} reps en todas` : `Última vez: ${formatQty(top)} kg` };
}

function ExerciseBlock({
  block,
  workoutId,
  onSaved,
  isRecord,
  locked,
  next,
  onNext,
}: {
  block: SessionBlock;
  workoutId: string;
  onSaved: (block: SessionBlock, weight: number, warmup: boolean) => void;
  isRecord: boolean;
  locked: boolean;
  next: string | null;
  onNext: () => void;
}) {
  const { exercise, target, previous, previousDay } = block;
  const unit = repsUnit(exercise.name, exercise.muscle);
  const timed = unit !== "reps";
  const [sets, addOptimistic] = useOptimistic<OptimisticSet[], OptimisticSet>(block.sets, (list, set) => [...list, set]);
  const [editing, setEditing] = useState<string | null>(null);
  const [warmup, setWarmup] = useState(false);

  const workingSets = sets.filter((s) => !s.is_warmup);
  const lastWorking = workingSets.at(-1);
  const hint = suggestion(block, timed);
  const seed = lastWorking ?? previous[workingSets.length] ?? previous.at(-1);
  const [weight, setWeight] = useState(seed?.weight ?? (timed ? 0 : 20));
  const [reps, setReps] = useState(seed?.reps ?? target?.reps ?? 10);

  const save = () => {
    const values = { weight: timed ? 0 : weight, reps, warmup };
    if (typeof navigator !== "undefined") navigator.vibrate?.(15);
    startTransition(async () => {
      addOptimistic({
        id: `tmp-${Date.now()}`,
        workout_id: workoutId,
        exercise_id: exercise.id,
        created_at: new Date().toISOString(),
        is_warmup: warmup,
        pending: true,
        weight: values.weight,
        reps: values.reps,
      });
      const result = await addSet(workoutId, exercise.id, values);
      if (result.status === "error") toast.error(result.message);
      else onSaved(block, values.weight, warmup);
    });
    setWarmup(false);
  };

  const targetDone = target ? workingSets.length >= target.sets : false;
  const plannedLeft = target ? Math.max(0, target.sets - workingSets.length) : 0;
  const bestSoFar = (set: OptimisticSet) => !set.is_warmup && set.weight > 0 && block.bestBefore > 0 && set.weight > block.bestBefore;
  const e1rm = !timed && weight > 0 ? estimate1RM(weight, reps) : 0;

  let workingNumber = 0;

  return (
    <article className="space-y-4 rounded-3xl border bg-card p-4">
      <header className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-2xl" aria-hidden>
          {muscleEmoji(exercise.muscle)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-semibold">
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
            {workingSets.length}/{target.sets}
          </span>
        )}
      </header>

      {hint && !targetDone && !locked && (
        <button
          type="button"
          onClick={() => setWeight(hint.weight)}
          className="flex w-full items-center gap-2.5 rounded-2xl bg-info-soft px-3 py-2.5 text-left text-sm text-primary transition active:scale-[0.99]"
        >
          <SparklesIcon className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">{hint.reason}</span>
          <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">Usar {formatQty(hint.weight)} kg</span>
        </button>
      )}

      <div className="space-y-1.5">
        <div className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 px-3 text-xs font-medium text-muted-foreground uppercase">
          <span>#</span>
          <span>Serie</span>
          <span className="flex items-center gap-1">
            <HistoryIcon className="size-3" aria-hidden />
            {previousDay ? formatShortDate(previousDay) : "Antes"}
          </span>
        </div>
        <ol className="space-y-1.5">
          {sets.map((set) => {
            const idx = set.is_warmup ? -1 : workingNumber++;
            const prev = idx >= 0 ? previous[idx] : undefined;
            return (
              <li key={set.id}>
                {editing === set.id ? (
                  <SetEditor set={set} timed={timed} unit={unit} onClose={() => setEditing(null)} />
                ) : (
                  <button
                    type="button"
                    disabled={set.pending || locked}
                    onClick={() => setEditing(set.id)}
                    className={cn(
                      "grid h-12 w-full grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-2xl px-3 text-left transition active:scale-[0.99] disabled:opacity-70",
                      set.is_warmup ? "bg-amber-500/10" : "bg-success-soft/60",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 items-center justify-center rounded-full text-xs font-bold text-white",
                        set.is_warmup ? "bg-amber-500" : "bg-success",
                      )}
                    >
                      {set.pending ? <Loader2Icon className="size-3.5 animate-spin" /> : set.is_warmup ? <FlameIcon className="size-3.5" /> : idx + 1}
                    </span>
                    <span className="flex items-center gap-1.5 text-base font-semibold tabular-nums">
                      {timed ? `${set.reps} ${unit}` : `${kg(set.weight)} × ${set.reps}`}
                      {bestSoFar(set) && <TrophyIcon className="size-4 text-amber-500" aria-label="Récord" />}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {set.is_warmup ? "calent." : prev ? (timed ? `${prev.reps}` : `${prev.weight === 0 ? "PC" : formatQty(prev.weight)}×${prev.reps}`) : ""}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
          {Array.from({ length: plannedLeft }).map((_, j) => {
            const prev = previous[workingSets.length + j];
            const current = j === 0;
            return (
              <li
                key={`plan-${j}`}
                className={cn(
                  "grid h-12 grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-2xl border border-dashed px-3",
                  current ? "border-primary/60 bg-primary/5" : "text-muted-foreground/70",
                )}
              >
                <span className={cn("flex size-7 items-center justify-center rounded-full border-2 text-xs font-bold", current ? "border-primary text-primary" : "border-muted-foreground/30")}>
                  {workingSets.length + j + 1}
                </span>
                <span className="text-sm">{current ? "Siguiente" : target ? `${target.reps}${timed ? ` ${unit}` : " reps"}` : ""}</span>
                <span className="text-xs tabular-nums">{prev ? (timed ? `${prev.reps}` : `${prev.weight === 0 ? "PC" : formatQty(prev.weight)}×${prev.reps}`) : ""}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {!locked && (
        <div className="space-y-3 rounded-2xl border bg-muted/30 p-3">
          {!timed && (
            <div className="space-y-1.5">
              <Stepper label="Peso" value={weight} onChange={setWeight} step={2.5} max={999} unit="kg" format={(v) => (v === 0 ? "PC" : formatQty(v))} />
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex gap-1.5">
                  {[-5, -1.25, 1.25, 5].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setWeight((w) => Math.min(999, Math.max(0, Math.round((w + d) * 100) / 100)))}
                      className="h-8 rounded-full bg-muted px-2.5 text-xs font-semibold tabular-nums transition active:scale-95"
                    >
                      {d > 0 ? "+" : "−"}
                      {formatQty(Math.abs(d))}
                    </button>
                  ))}
                </div>
                {weight > 0 && !NO_PLATES.test(exercise.name) && (
                  <PlateCalculator
                    weight={weight}
                    trigger={
                      <button type="button" className="flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-xs font-semibold transition active:scale-95">
                        <DumbbellIcon className="size-3.5" aria-hidden /> Discos
                      </button>
                    }
                  />
                )}
              </div>
            </div>
          )}
          <Stepper label={unit === "reps" ? "Repeticiones" : unit === "min" ? "Minutos" : "Segundos"} value={reps} onChange={setReps} step={unit === "seg" ? 5 : 1} min={1} max={999} unit={unit} />
          {e1rm > 0 && reps > 1 && <p className="text-center text-xs text-muted-foreground">1RM estimado ≈ {formatQty(Math.round(e1rm * 10) / 10)} kg</p>}
          <div className="flex gap-2">
            <Chip selected={warmup} onClick={() => setWarmup((w) => !w)} className="h-14 shrink-0 gap-1.5 rounded-2xl px-4">
              <FlameIcon className="size-4" aria-hidden /> Calent.
            </Chip>
            <Button onClick={save} className={cn("h-14 flex-1 rounded-2xl text-base", warmup && "bg-amber-500 text-white hover:bg-amber-500/90")}>
              <CheckIcon /> {warmup ? "Guardar calentamiento" : `Guardar serie ${workingSets.length + 1}`}
            </Button>
          </div>
        </div>
      )}

      {targetDone && next && (
        <Button variant="secondary" onClick={onNext} className="h-12 w-full justify-between rounded-2xl px-4 text-base">
          <span className="truncate">Siguiente: {next}</span> <ArrowRightIcon />
        </Button>
      )}
    </article>
  );
}

function SetEditor({ set, timed, unit, onClose }: { set: WorkoutSet; timed: boolean; unit: string; onClose: () => void }) {
  const [weight, setWeight] = useState(set.weight);
  const [reps, setReps] = useState(set.reps);
  const [warmup, setWarmup] = useState(set.is_warmup);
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
      <Chip selected={warmup} onClick={() => setWarmup((w) => !w)} className="h-10 w-full gap-1.5">
        <FlameIcon className="size-4" aria-hidden /> Es calentamiento
      </Chip>
      <div className="grid grid-cols-3 gap-2">
        <Button variant="ghost" disabled={pending} onClick={() => run(() => deleteSet(set.id))} className="h-11 text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2Icon /> Borrar
        </Button>
        <Button variant="outline" disabled={pending} onClick={onClose} className="h-11">
          <XIcon /> Cancelar
        </Button>
        <Button disabled={pending} onClick={() => run(() => updateSet(set.id, { weight: timed ? 0 : weight, reps, warmup }))} className="h-11">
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
        {REST_OPTIONS.map((s) => (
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
