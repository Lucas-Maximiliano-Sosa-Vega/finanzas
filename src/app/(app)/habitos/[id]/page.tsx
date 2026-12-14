import { CalendarCheckIcon, ChevronLeftIcon, FlameIcon, PercentIcon, TrophyIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { HabitDetailActions } from "@/features/habits/components/habit-detail-actions";
import { HabitBars, HabitHeatmap } from "@/features/habits/components/habit-heatmap";
import { TIME_OF_DAY, habitStats, isCheck } from "@/features/habits/model";
import { getHabitsData } from "@/features/habits/queries";
import { addDays, type ISODate } from "@/lib/finance/dates";
import { formatLongDate } from "@/lib/format";
import { describeDays, formatAmount } from "@/lib/life/days";

export const metadata: Metadata = { title: "Hábito" };

export default async function HabitDetailPage({ params }: PageProps<"/habitos/[id]">) {
  const [{ id }, data] = await Promise.all([params, getHabitsData()]);
  const habit = [...data.habits, ...data.archived].find((h) => h.id === id);
  if (!habit) notFound();

  const totals = data.totals.get(habit.id) ?? new Map<ISODate, number>();
  const skipped = data.skipped.get(habit.id) ?? new Set<ISODate>();
  const stats = habitStats(habit, totals, skipped, data.today, data.windowStart);
  const notes = [...(data.notes.get(habit.id) ?? new Map<ISODate, string>())].sort(([a], [b]) => b.localeCompare(a)).slice(0, 10);

  const last30 = Array.from({ length: 30 }, (_, i) => totals.get(addDays(data.today, -i)) ?? 0);
  const sum30 = last30.reduce((s, v) => s + v, 0);
  const daysWithData = last30.filter((v) => v > 0).length;
  const moment = TIME_OF_DAY.find((t) => t.value === habit.time_of_day);

  return (
    <div className="space-y-8">
      <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
        <Link href="/habitos">
          <ChevronLeftIcon className="size-5" /> Hábitos
        </Link>
      </Button>

      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <span
            className="flex size-16 shrink-0 items-center justify-center rounded-3xl text-4xl"
            style={{ backgroundColor: `color-mix(in oklab, ${habit.color} 18%, transparent)` }}
            aria-hidden
          >
            {habit.emoji}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{habit.name}</h1>
            <p className="text-sm text-muted-foreground">
              {isCheck(habit)
                ? "Marcar como hecho"
                : `${habit.goal === "at_most" ? "Máximo" : "Meta"} ${formatAmount(habit.target, habit.unit)} por día`}
              {" · "}
              {describeDays(habit.days)}
              {moment && moment.value !== "any" && ` · ${moment.emoji} ${moment.label}`}
            </p>
          </div>
        </div>
        <HabitDetailActions habit={habit} />
      </header>

      <section className="grid grid-cols-2 gap-3" aria-label="Estadísticas">
        <StatCard label="Racha actual" value={`${stats.current} días`} icon={FlameIcon} tone="danger" />
        <StatCard label="Mejor racha" value={`${stats.best} días`} icon={TrophyIcon} tone="success" />
        <StatCard
          label="Últimos 30 días"
          value={stats.rate30 === null ? "—" : `${Math.round(stats.rate30 * 100)} %`}
          icon={PercentIcon}
          tone="info"
          hint="de los días que tocaba"
        />
        <StatCard
          label={isCheck(habit) ? "Días cumplidos" : "Promedio diario"}
          value={isCheck(habit) ? String(stats.doneDays) : formatAmount(daysWithData ? sum30 / 30 : 0, habit.unit)}
          icon={CalendarCheckIcon}
          tone="savings"
          hint={isCheck(habit) ? "en el último año" : "últimos 30 días"}
        />
      </section>

      <section className="space-y-3 rounded-3xl border bg-card p-4">
        <h2 className="text-lg font-semibold">Calendario</h2>
        <HabitHeatmap habit={habit} totals={totals} skipped={skipped} today={data.today} />
      </section>

      {!isCheck(habit) && (
        <section className="space-y-3 rounded-3xl border bg-card p-4">
          <h2 className="text-lg font-semibold">Últimos 30 días</h2>
          <HabitBars habit={habit} totals={totals} today={data.today} />
        </section>
      )}

      {notes.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Notas</h2>
          <ul className="divide-y rounded-3xl border bg-card">
            {notes.map(([day, note]) => (
              <li key={day} className="space-y-0.5 px-4 py-3">
                <p className="text-xs font-medium text-muted-foreground first-letter:uppercase">{formatLongDate(day)}</p>
                <p className="text-base">{note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
