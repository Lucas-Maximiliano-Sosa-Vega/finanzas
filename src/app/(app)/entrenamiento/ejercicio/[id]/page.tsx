import { ChevronLeftIcon, DumbbellIcon, GaugeIcon, TrophyIcon, LayersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Sparkline } from "@/components/life/sparkline";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { muscleEmoji, muscleLabel, repsUnit } from "@/features/training/library";
import { getExerciseHistory } from "@/features/training/queries";
import { formatShortDate } from "@/lib/format";
import { formatQty } from "@/lib/life/days";

export const metadata: Metadata = { title: "Ejercicio" };

export default async function ExercisePage({ params }: PageProps<"/entrenamiento/ejercicio/[id]">) {
  const { id } = await params;
  const data = await getExerciseHistory(id);
  if (!data) notFound();

  const { exercise, sessions } = data;
  const unit = repsUnit(exercise.name, exercise.muscle);
  const timed = unit !== "reps";
  const bestWeight = Math.max(0, ...sessions.flatMap((s) => s.sets.map((x) => x.weight)));
  const best1RM = Math.max(0, ...sessions.map((s) => s.e1rm));
  const last = sessions.at(-1);

  return (
    <div className="space-y-6">
      <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
        <Link href="/entrenamiento">
          <ChevronLeftIcon className="size-5" /> Entrenamiento
        </Link>
      </Button>

      <header className="flex items-center gap-3">
        <span className="flex size-14 items-center justify-center rounded-3xl bg-muted text-3xl" aria-hidden>
          {muscleEmoji(exercise.muscle)}
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{exercise.name}</h1>
          <p className="text-sm text-muted-foreground">{muscleLabel(exercise.muscle)}</p>
        </div>
      </header>

      {sessions.length === 0 ? (
        <p className="rounded-3xl border border-dashed p-6 text-center text-muted-foreground">Todavía no registraste series de este ejercicio.</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3">
            {timed ? (
              <StatCard label="Mejor marca" value={`${Math.max(...sessions.flatMap((s) => s.sets.map((x) => x.reps)))} ${unit}`} icon={TrophyIcon} tone="success" />
            ) : (
              <StatCard label="Peso máximo" value={`${formatQty(bestWeight)} kg`} icon={TrophyIcon} tone="success" />
            )}
            <StatCard
              label={timed ? "Total acumulado" : "1RM estimado"}
              value={timed ? `${formatQty(sessions.reduce((t, s) => t + s.sets.reduce((a, x) => a + x.reps, 0), 0))} ${unit}` : `${formatQty(Math.round(best1RM))} kg`}
              icon={GaugeIcon}
              tone="info"
            />
            <StatCard label="Sesiones" value={String(sessions.length)} icon={LayersIcon} tone="savings" />
            <StatCard
              label="Última vez"
              value={last ? formatShortDate(last.day) : "—"}
              icon={DumbbellIcon}
              tone="info"
              hint={last ? (timed ? `${last.best.reps} ${unit}` : `${formatQty(last.best.weight)} kg × ${last.best.reps}`) : undefined}
            />
          </section>

          {sessions.length > 1 && (
            <section className="space-y-2 rounded-3xl border bg-card p-4">
              <h2 className="text-lg font-semibold">{timed ? "Duración por sesión" : "Fuerza estimada (1RM)"}</h2>
              <Sparkline
                values={sessions.map((s) => (timed ? s.best.reps : Math.round(s.e1rm)))}
                color="var(--status-good)"
                height={96}
                label="Progreso del ejercicio"
                className="w-full"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{formatShortDate(sessions[0]!.day)}</span>
                <span>{formatShortDate(sessions.at(-1)!.day)}</span>
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Sesiones</h2>
            <ul className="divide-y rounded-3xl border bg-card">
              {[...sessions].reverse().map((s) => (
                <li key={s.workoutId}>
                  <Link href={`/entrenamiento/sesion/${s.workoutId}`} className="block space-y-1 px-4 py-3 hover:bg-muted/40">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">
                        {formatShortDate(s.day)} · {s.name}
                      </span>
                      {!timed && <span className="text-sm font-semibold tabular-nums">{formatQty(Math.round(s.volume))} kg</span>}
                    </span>
                    <span className="block text-sm text-muted-foreground tabular-nums">
                      {s.sets.map((x) => (timed ? `${x.reps} ${unit}` : `${x.weight === 0 ? "PC" : formatQty(x.weight)}×${x.reps}`)).join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
