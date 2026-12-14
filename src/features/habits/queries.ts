import "server-only";

import { getProfile } from "@/features/settings/queries";
import { requireUser } from "@/lib/auth";
import { addDays, todayIn, type ISODate } from "@/lib/finance/dates";
import { fetchAll } from "@/lib/life/fetch-all";
import { createClient } from "@/lib/supabase/server";

import type { Habit } from "./model";

/** Días de historial para rachas y estadísticas. */
export const HISTORY_DAYS = 365;

export interface HabitsData {
  today: ISODate;
  windowStart: ISODate;
  habits: Habit[];
  archived: Habit[];
  /** habitId → día → total */
  totals: Map<string, Map<ISODate, number>>;
  /** habitId → días saltados */
  skipped: Map<string, Set<ISODate>>;
  /** habitId → día → nota */
  notes: Map<string, Map<ISODate, string>>;
  checkins: Map<ISODate, { mood: number | null; energy: number | null }>;
}

const HABIT_COLUMNS = "id, name, emoji, color, unit, target, steps, goal, days, time_of_day, position, is_archived, created_at";

export async function getHabitsData(): Promise<HabitsData> {
  await requireUser();
  const [profile, supabase] = await Promise.all([getProfile(), createClient()]);
  const today = todayIn(profile.timezone);
  const windowStart = addDays(today, -HISTORY_DAYS);

  const [habitsResult, totalRows, dayRows, checkinRows] = await Promise.all([
    supabase.from("habits").select(HABIT_COLUMNS).order("position").order("created_at"),
    fetchAll((from, to) => supabase.rpc("habit_totals", { p_from: windowStart, p_to: today }).range(from, to)),
    fetchAll((from, to) =>
      supabase.from("habit_days").select("habit_id, day, note, skipped").gte("day", windowStart).range(from, to),
    ),
    supabase.from("daily_checkins").select("day, mood, energy").gte("day", addDays(today, -60)),
  ]);
  if (habitsResult.error) throw new Error(habitsResult.error.message);

  const all: Habit[] = habitsResult.data.map(({ created_at, ...h }) => ({
    ...h,
    target: Number(h.target),
    steps: h.steps.map(Number),
    createdDay: todayIn(profile.timezone, new Date(created_at)),
  }));

  const totals = new Map<string, Map<ISODate, number>>();
  for (const row of totalRows) {
    const map = totals.get(row.habit_id) ?? new Map<ISODate, number>();
    map.set(row.day, Number(row.total));
    totals.set(row.habit_id, map);
  }

  const skipped = new Map<string, Set<ISODate>>();
  const notes = new Map<string, Map<ISODate, string>>();
  for (const row of dayRows) {
    if (row.skipped) skipped.set(row.habit_id, (skipped.get(row.habit_id) ?? new Set()).add(row.day));
    if (row.note) notes.set(row.habit_id, (notes.get(row.habit_id) ?? new Map()).set(row.day, row.note));
  }

  return {
    today,
    windowStart,
    habits: all.filter((h) => !h.is_archived),
    archived: all.filter((h) => h.is_archived),
    totals,
    skipped,
    notes,
    checkins: new Map((checkinRows.data ?? []).map((c) => [c.day, { mood: c.mood, energy: c.energy }])),
  };
}
