import { addDays, weekdayMondayFirst, type ISODate } from "@/lib/finance/dates";
import { formatShortDate } from "@/lib/format";
import { WEEKDAY_LETTER, formatAmount } from "@/lib/life/days";

import { isDone, isScheduled, progressOf, type Habit } from "../model";

interface HeatmapProps {
  habit: Habit;
  totals: ReadonlyMap<ISODate, number>;
  skipped: ReadonlySet<ISODate>;
  today: ISODate;
  weeks?: number;
}

/** Calendario tipo GitHub: cada cuadrito es un día (columnas = semanas). */
export function HabitHeatmap({ habit, totals, skipped, today, weeks = 16 }: HeatmapProps) {
  const lastMonday = addDays(today, -weekdayMondayFirst(today));
  const start = addDays(lastMonday, -(weeks - 1) * 7);

  const columns: ISODate[][] = [];
  for (let w = 0; w < weeks; w++) {
    columns.push(Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  }

  const cell = (day: ISODate) => {
    if (day > today) return { bg: "transparent", border: "transparent", title: "" };
    const total = totals.get(day) ?? 0;
    const label = `${formatShortDate(day)}: ${habit.unit ? formatAmount(total, habit.unit) : total > 0 ? "hecho" : "—"}`;
    if (day < habit.createdDay && total === 0) return { bg: "transparent", border: "var(--border)", title: label };
    if (skipped.has(day)) return { bg: "var(--muted)", border: "transparent", title: `${label} (saltado)` };
    if (!isScheduled(habit, day) && total === 0) return { bg: "transparent", border: "var(--border)", title: `${label} (no tocaba)` };
    if (habit.goal === "at_most") {
      return isDone(habit, total)
        ? { bg: habit.color, border: "transparent", title: label }
        : { bg: "var(--status-critical)", border: "transparent", title: `${label} (te pasaste)` };
    }
    const p = progressOf(habit, total);
    if (p === 0) return { bg: "color-mix(in oklab, var(--muted-foreground) 14%, transparent)", border: "transparent", title: label };
    return { bg: `color-mix(in oklab, ${habit.color} ${Math.round(25 + p * 75)}%, transparent)`, border: "transparent", title: label };
  };

  return (
    <div className="flex gap-1.5">
      <div className="grid grid-rows-7 gap-1 pt-0.5 text-[0.6rem] leading-none text-muted-foreground">
        {WEEKDAY_LETTER.map((l, i) => (
          <span key={i} className="flex h-3.5 items-center sm:h-4">
            {i % 2 === 0 ? l : ""}
          </span>
        ))}
      </div>
      <div className="flex flex-1 justify-between gap-1 overflow-hidden" role="img" aria-label={`Historial de ${habit.name}`}>
        {columns.map((col) => (
          <div key={col[0]} className="grid grid-rows-7 gap-1">
            {col.map((day) => {
              const c = cell(day);
              return (
                <span
                  key={day}
                  title={c.title}
                  className="block size-3.5 rounded-[4px] border sm:size-4"
                  style={{ backgroundColor: c.bg, borderColor: c.border }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Barras de los últimos 30 días con la línea de la meta (hábitos por cantidad). */
export function HabitBars({ habit, totals, today, days = 30 }: { habit: Habit; totals: ReadonlyMap<ISODate, number>; today: ISODate; days?: number }) {
  const series = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, -(days - 1 - i));
    return { day, total: totals.get(day) ?? 0 };
  });
  const max = Math.max(habit.target * 1.2, ...series.map((s) => s.total)) || 1;
  const targetY = 100 - (habit.target / max) * 100;

  return (
    <div className="space-y-2">
      <div className="relative h-32" role="img" aria-label={`Últimos ${days} días de ${habit.name}`}>
        <div className="absolute inset-x-0 border-t border-dashed border-muted-foreground/50" style={{ top: `${targetY}%` }} aria-hidden />
        <div className="flex h-full items-end gap-[3px]">
          {series.map(({ day, total }) => (
            <div
              key={day}
              title={`${formatShortDate(day)}: ${formatAmount(total, habit.unit)}`}
              className="flex-1 rounded-t-[3px]"
              style={{
                height: `${Math.max((total / max) * 100, total > 0 ? 3 : 1)}%`,
                backgroundColor:
                  total === 0
                    ? "color-mix(in oklab, var(--muted-foreground) 15%, transparent)"
                    : isDone(habit, total)
                      ? habit.color
                      : habit.goal === "at_most"
                        ? "var(--status-critical)"
                        : `color-mix(in oklab, ${habit.color} 45%, transparent)`,
              }}
            />
          ))}
        </div>
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{formatShortDate(series[0]!.day)}</span>
        <span>Meta: {formatAmount(habit.target, habit.unit)}</span>
        <span>Hoy</span>
      </div>
    </div>
  );
}
