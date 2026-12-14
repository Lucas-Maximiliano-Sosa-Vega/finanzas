import { FlameIcon, PlusIcon, SparklesIcon } from "lucide-react";
import type { Metadata } from "next";

import { DayStrip } from "@/components/life/day-strip";
import { ProgressRing } from "@/components/life/progress-ring";
import { Button } from "@/components/ui/button";
import { ArchivedHabits } from "@/features/habits/components/archived-habits";
import { CheckinCard } from "@/features/habits/components/checkin-card";
import { HabitFormSheet } from "@/features/habits/components/habit-form";
import { HabitList, type HabitItem } from "@/features/habits/components/habit-list";
import { habitStats, isDone, isScheduled, type Habit } from "@/features/habits/model";
import { getHabitsData, type HabitsData } from "@/features/habits/queries";
import { addDays, type ISODate } from "@/lib/finance/dates";
import { formatLongDate } from "@/lib/format";
import { resolveDay } from "@/lib/life/days";

export const metadata: Metadata = { title: "Hábitos" };

/** ¿Cuenta este hábito ese día? (programado, ya existía y no saltado) */
const counts = (data: HabitsData, habit: Habit, day: ISODate) =>
  habit.createdDay <= day && isScheduled(habit, day) && !data.skipped.get(habit.id)?.has(day);

function dayProgress(data: HabitsData, day: ISODate): number | undefined {
  const active = data.habits.filter((h) => counts(data, h, day));
  if (active.length === 0) return undefined;
  const done = active.filter((h) => isDone(h, data.totals.get(h.id)?.get(day) ?? 0) && !(h.goal === "at_most" && day === data.today)).length;
  return done / active.length;
}

export default async function HabitsPage({ searchParams }: PageProps<"/habitos">) {
  const [{ dia }, data] = await Promise.all([searchParams, getHabitsData()]);
  const day = resolveDay(dia, data.today);
  const isToday = day === data.today;

  const items: HabitItem[] = data.habits
    .filter((h) => h.createdDay <= day || data.totals.get(h.id)?.has(day))
    .map((habit) => {
      const totals = data.totals.get(habit.id) ?? new Map<ISODate, number>();
      const skipped = data.skipped.get(habit.id) ?? new Set<ISODate>();
      return {
        habit,
        total: totals.get(day) ?? 0,
        note: data.notes.get(habit.id)?.get(day) ?? null,
        skipped: skipped.has(day),
        streak: habitStats(habit, totals, skipped, data.today, data.windowStart).current,
        scheduled: isScheduled(habit, day),
      };
    });

  const active = items.filter((i) => i.scheduled && !i.skipped);
  const done = active.filter((i) => isDone(i.habit, i.total)).length;
  const best = [...items].sort((a, b) => b.streak - a.streak)[0];

  const strip: Record<ISODate, number> = {};
  for (let i = 0; i < 14; i++) {
    const d = addDays(data.today, -i);
    const p = dayProgress(data, d);
    if (p !== undefined) strip[d] = p;
  }

  const newHabitButton = (
    <Button className="h-11 rounded-full px-4 text-base">
      <PlusIcon /> Nuevo
    </Button>
  );

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Hábitos</h1>
          <p className="text-base text-muted-foreground first-letter:uppercase">{isToday ? "Hoy" : formatLongDate(day)}</p>
        </div>
        <HabitFormSheet trigger={newHabitButton} existingNames={[...data.habits, ...data.archived].map((h) => h.name)} />
      </header>

      <DayStrip basePath="/habitos" selected={day} today={data.today} progress={strip} />

      {data.habits.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-3xl border border-dashed px-6 py-12 text-center">
          <span className="text-5xl" aria-hidden>
            🌱
          </span>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">Empieza con un hábito</h2>
            <p className="text-base text-muted-foreground">Agua, gimnasio, lectura… elige de la lista con un toque.</p>
          </div>
          <HabitFormSheet
            existingNames={data.archived.map((h) => h.name)}
            trigger={
              <Button className="h-12 rounded-full px-6 text-base">
                <SparklesIcon /> Elegir hábitos
              </Button>
            }
          />
        </section>
      ) : (
        <>
          <section className="flex items-center gap-4 rounded-3xl border bg-card p-4" aria-label="Resumen del día">
            <ProgressRing value={active.length ? done / active.length : 0} size={72} stroke={7} color="var(--status-good)" label="Hábitos cumplidos">
              <span className="text-lg font-semibold tabular-nums">{active.length ? Math.round((done / active.length) * 100) : 0}%</span>
            </ProgressRing>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-lg font-semibold">
                {done} de {active.length} {active.length === 1 ? "hábito" : "hábitos"}
              </p>
              <p className="text-sm text-muted-foreground">
                {active.length > 0 && done === active.length ? "¡Día completo! 🎉" : isToday ? "Vas bien, sigue así." : "Resumen de ese día."}
              </p>
              {best && best.streak > 1 && (
                <p className="flex items-center gap-1 truncate text-sm font-medium text-orange-500">
                  <FlameIcon className="size-4 shrink-0" aria-hidden />
                  {best.streak} días · {best.habit.name}
                </p>
              )}
            </div>
          </section>

          <HabitList items={items} day={day} isToday={isToday} />

          <CheckinCard day={day} isToday={isToday} checkin={data.checkins.get(day) ?? { mood: null, energy: null }} />
        </>
      )}

      <ArchivedHabits habits={data.archived} />
    </div>
  );
}
