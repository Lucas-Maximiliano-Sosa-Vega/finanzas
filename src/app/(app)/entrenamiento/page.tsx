import { ChevronRightIcon, DumbbellIcon, PlayIcon, PlusIcon, TrophyIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { BodyWeightCard } from "@/features/training/components/body-weight-card";
import { Consistency } from "@/features/training/components/consistency";
import { NewRoutineSheet } from "@/features/training/components/new-routine-sheet";
import { StartWorkoutButton } from "@/features/training/components/start-workout";
import { muscleEmoji } from "@/features/training/library";
import { getTrainingOverview } from "@/features/training/queries";
import { weekdayMondayFirst } from "@/lib/finance/dates";
import { formatShortDate } from "@/lib/format";
import { WEEKDAY_LETTER, WEEKDAY_NAME, describeDays, formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Entrenamiento" };

const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

export default async function TrainingPage() {
  const data = await getTrainingOverview();
  const weekday = weekdayMondayFirst(data.today);
  const todays = data.routines.filter((r) => r.days.includes(weekday));
  const others = data.routines.filter((r) => !r.days.includes(weekday));
  const doneToday = data.workouts.filter((w) => w.day === data.today && w.finished_at);

  return (
    <div className="space-y-7">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Entrenamiento</h1>
          <p className="text-base text-muted-foreground first-letter:uppercase">{WEEKDAY_NAME[weekday]}</p>
        </div>
        <NewRoutineSheet
          trigger={
            <Button variant="outline" className="h-11 rounded-full px-4 text-base">
              <PlusIcon /> Rutina
            </Button>
          }
        />
      </header>

      {/* Hoy */}
      <section className="space-y-3 rounded-3xl border bg-card p-4" aria-label="Hoy">
        {data.inProgress ? (
          <>
            <p className="text-sm font-medium text-muted-foreground">Entrenamiento en curso</p>
            <Button asChild className="h-14 w-full justify-start gap-3 rounded-2xl px-5 text-base">
              <Link href={`/entrenamiento/sesion/${data.inProgress.id}`}>
                <PlayIcon className="size-5" /> Continuar {data.inProgress.name}
                <span className="ml-auto text-sm opacity-80">{data.inProgress.sets} series</span>
              </Link>
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-muted-foreground">
              {doneToday.length > 0
                ? `✅ Hoy ya entrenaste ${doneToday.map((w) => w.name).join(" y ")}`
                : todays.length > 0
                  ? "Hoy te toca"
                  : data.routines.length > 0
                    ? "Hoy no tienes rutina asignada: descanso o entreno libre"
                    : "Arma tu primera rutina o entrena libre"}
            </p>
            {todays.map((r) => (
              <StartWorkoutButton key={r.id} routineId={r.id} label={`Empezar ${r.name}`} color={r.color} className="w-full" />
            ))}
            <div className="flex flex-wrap gap-2">
              {others.map((r) => (
                <StartWorkoutButton key={r.id} routineId={r.id} label={r.name} variant="soft" className="h-11 flex-1 rounded-full text-sm" />
              ))}
              <StartWorkoutButton routineId={null} label="Entreno libre" variant="soft" className="h-11 flex-1 rounded-full text-sm" />
            </div>
          </>
        )}
      </section>

      {/* Semana */}
      <section className="space-y-3 rounded-3xl border bg-card p-4" aria-label="Esta semana">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Esta semana</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {data.week.count} {data.week.count === 1 ? "día" : "días"} · {formatQty(Math.round(data.week.volume))} kg
          </p>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_LETTER.map((letter, d) => {
            const trained = data.week.days.has(d);
            const planned = data.routines.some((r) => r.days.includes(d));
            return (
              <div key={d} className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full text-sm font-semibold",
                    trained ? "bg-status-good text-white" : planned ? "border-2 border-dashed border-muted-foreground/40" : "bg-muted text-muted-foreground",
                    d === weekday && !trained && "ring-2 ring-primary",
                  )}
                  aria-label={`${WEEKDAY_NAME[d]}: ${trained ? "entrenaste" : planned ? "planificado" : "descanso"}`}
                >
                  {trained ? "✓" : letter}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <Consistency today={data.today} heat={data.heat} streak={data.streak} weekMuscles={data.weekMuscles} />

      {/* Rutinas */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mis rutinas</h2>
        {data.routines.length === 0 ? (
          <NewRoutineSheet
            trigger={
              <button type="button" className="flex w-full flex-col items-center gap-2 rounded-3xl border border-dashed px-6 py-10 text-center">
                <DumbbellIcon className="size-10 text-muted-foreground" aria-hidden />
                <span className="text-lg font-semibold">Crea tu primera rutina</span>
                <span className="text-sm text-muted-foreground">Push/Pull/Legs, Torso/Pierna o Full body con un toque.</span>
              </button>
            }
          />
        ) : (
          <ul className="space-y-2.5">
            {data.routines.map((r) => (
              <li key={r.id}>
                <Link href={`/entrenamiento/rutina/${r.id}`} className="flex items-center gap-3 rounded-3xl border bg-card p-4 transition hover:bg-muted/40">
                  <span className="h-12 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{r.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {describeDays(r.days)} · {r.exercises.length} ejercicios
                    </span>
                  </span>
                  <ChevronRightIcon className="size-5 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BodyWeightCard weights={data.bodyWeights} today={data.today} />

      {/* Récords */}
      {data.records.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <TrophyIcon className="size-5 text-amber-500" aria-hidden /> Récords y progreso
          </h2>
          <ul className="divide-y rounded-3xl border bg-card">
            {data.records.slice(0, 8).map((r) => (
              <li key={r.exercise.id}>
                <Link href={`/entrenamiento/ejercicio/${r.exercise.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                  <span className="text-xl" aria-hidden>
                    {muscleEmoji(r.exercise.muscle)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.exercise.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {r.sessions} sesiones · última {formatShortDate(r.lastDay)}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block font-semibold">{r.bestWeight ? `${formatQty(r.bestWeight)} kg` : "—"}</span>
                    <span className="block text-xs text-muted-foreground">1RM ≈ {formatQty(Math.round(r.best1RM))}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Historial */}
      {data.workouts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Historial</h2>
          <ul className="divide-y rounded-3xl border bg-card">
            {data.workouts.slice(0, 12).map((w) => (
              <li key={w.id}>
                <Link href={`/entrenamiento/sesion/${w.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                  <span className="w-12 shrink-0 text-center text-sm font-semibold text-muted-foreground">{formatShortDate(w.day)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {w.name}
                      {!w.finished_at && <span className="ml-2 text-xs font-normal text-primary">en curso</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {w.exercises} ejercicios · {w.sets} series
                      {w.finished_at && ` · ${minutesBetween(w.started_at, w.finished_at)} min`}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{formatQty(Math.round(w.volume))} kg</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
