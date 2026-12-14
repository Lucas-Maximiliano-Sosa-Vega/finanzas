import { addDays, type ISODate } from "@/lib/finance/dates";
import { weekdayOf } from "@/lib/life/days";
import type { Tables } from "@/types/database";

export type Habit = Pick<
  Tables<"habits">,
  "id" | "name" | "emoji" | "color" | "unit" | "target" | "steps" | "goal" | "days" | "time_of_day" | "position" | "is_archived"
> & { createdDay: ISODate };

export type TimeOfDay = Habit["time_of_day"];

export const TIME_OF_DAY: { value: TimeOfDay; label: string; emoji: string }[] = [
  { value: "morning", label: "Mañana", emoji: "🌅" },
  { value: "afternoon", label: "Tarde", emoji: "☀️" },
  { value: "night", label: "Noche", emoji: "🌙" },
  { value: "any", label: "Cualquier momento", emoji: "🕐" },
];

/** Hábito de "marcar como hecho" (sin unidad). */
export const isCheck = (habit: Pick<Habit, "unit">) => habit.unit === null;

export const isScheduled = (habit: Pick<Habit, "days">, day: ISODate) => habit.days.includes(weekdayOf(day));

/** at_least: llegó a la meta · at_most: no se pasó. */
export function isDone(habit: Pick<Habit, "goal" | "target">, total: number): boolean {
  return habit.goal === "at_most" ? total <= habit.target : total >= habit.target;
}

/** Avance para anillos y barras (0 … 1). En "no pasarme" muestra cuánto del máximo usaste. */
export function progressOf(habit: Pick<Habit, "target">, total: number): number {
  return habit.target > 0 ? Math.min(total / habit.target, 1) : 0;
}

export interface HabitStats {
  current: number;
  best: number;
  /** % de días programados cumplidos en los últimos 30 días (null si no hubo). */
  rate30: number | null;
  /** Días cumplidos en total (ventana consultada). */
  doneDays: number;
}

/**
 * Rachas: los días no programados y los "saltados" no cortan la racha.
 * Hoy, si todavía no llegaste a la meta, tampoco la corta (el día no terminó).
 */
export function habitStats(
  habit: Habit,
  totals: ReadonlyMap<ISODate, number>,
  skipped: ReadonlySet<ISODate>,
  today: ISODate,
  windowStart: ISODate,
): HabitStats {
  const start = habit.createdDay > windowStart ? habit.createdDay : windowStart;
  const rateFrom = addDays(today, -29);
  let run = 0;
  let best = 0;
  let doneDays = 0;
  let rateDone = 0;
  let rateTotal = 0;

  for (let day = start; day <= today; day = addDays(day, 1)) {
    if (!isScheduled(habit, day) || skipped.has(day)) continue;
    const total = totals.get(day) ?? 0;
    const done = isDone(habit, total);
    // "No pasarme": hoy cuenta como cumplido mientras no te pases, pero se confirma al terminar el día.
    const pendingToday = day === today && (habit.goal === "at_least" ? !done : true);

    if (done) {
      run += 1;
      doneDays += 1;
      best = Math.max(best, run);
    } else if (!pendingToday) {
      run = 0;
    }

    if (day >= rateFrom && !(day === today && !done)) {
      rateTotal += 1;
      if (done) rateDone += 1;
    }
  }

  return { current: run, best, rate30: rateTotal > 0 ? rateDone / rateTotal : null, doneDays };
}
