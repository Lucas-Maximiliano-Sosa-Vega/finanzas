import "server-only";

import { getProfile } from "@/features/settings/queries";
import { requireUser } from "@/lib/auth";
import { addDays, todayIn, type ISODate } from "@/lib/finance/dates";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_GOALS, type FoodItem, type Meal } from "./foods";
import type { SavedFood } from "./model";

const num = <T extends Record<string, unknown>>(row: T, keys: (keyof T)[]) => {
  const out = { ...row };
  for (const k of keys) out[k] = Number(row[k]) as T[keyof T];
  return out;
};

export async function getNutritionData(day: ISODate) {
  await requireUser();
  const [profile, supabase] = await Promise.all([getProfile(), createClient()]);
  const today = todayIn(profile.timezone);
  const since = addDays(today, -60);

  const [goals, entries, recentRows, foods, weight, water] = await Promise.all([
    supabase.from("nutrition_goals").select("kcal, protein_g, carbs_g, fat_g").maybeSingle(),
    supabase
      .from("meal_entries")
      .select("id, day, meal, name, serving, servings, kcal, protein, carbs, fat")
      .gte("day", addDays(day, -1))
      .lte("day", day)
      .order("created_at"),
    supabase
      .from("meal_entries")
      .select("day, name, serving, kcal, protein, carbs, fat, servings")
      .gte("day", since)
      .order("created_at", { ascending: false })
      .limit(600),
    supabase.from("foods").select("id, name, serving, kcal, protein, carbs, fat").order("name"),
    supabase.from("body_weights").select("weight").order("day", { ascending: false }).limit(1),
    supabase.from("habits").select("id, name, emoji, target").eq("unit", "ml").eq("is_archived", false).limit(1),
  ]);
  if (entries.error) throw new Error(entries.error.message);

  const fields = ["servings", "kcal", "protein", "carbs", "fat"] as const;
  const all = entries.data.map((e) => num(e, [...fields]));

  // Frecuentes: lo que más comes, con los últimos valores usados.
  const frequent = new Map<string, FoodItem & { count: number; servings: number }>();
  for (const raw of recentRows.data ?? []) {
    const r = num(raw, [...fields]);
    const key = r.name.toLowerCase();
    const current = frequent.get(key);
    if (current) current.count += 1;
    else frequent.set(key, { name: r.name, serving: r.serving ?? "1 porción", kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, count: 1, servings: r.servings });
  }

  let waterToday: { name: string; emoji: string; total: number; target: number; habitId: string } | null = null;
  const waterHabit = water.data?.[0];
  if (waterHabit) {
    const { data: logs } = await supabase.from("habit_logs").select("amount").eq("habit_id", waterHabit.id).eq("day", day);
    waterToday = {
      habitId: waterHabit.id,
      name: waterHabit.name,
      emoji: waterHabit.emoji,
      target: Number(waterHabit.target),
      total: (logs ?? []).reduce((s, l) => s + Number(l.amount), 0),
    };
  }

  return {
    today,
    goals: goals.data ?? null,
    effectiveGoals: goals.data ?? DEFAULT_GOALS,
    entries: all.filter((e) => e.day === day),
    yesterday: all.filter((e) => e.day === addDays(day, -1)),
    frequent: [...frequent.values()].sort((a, b) => b.count - a.count).slice(0, 20),
    foods: (foods.data ?? []).map((food) => num(food, ["kcal", "protein", "carbs", "fat"])) as SavedFood[],
    lastWeight: weight.data?.[0] ? Number(weight.data[0].weight) : null,
    water: waterToday,
  };
}

/** kcal por día de los últimos `days` días (para la tira de días). */
export async function getCaloriesByDay(today: ISODate, days = 14): Promise<Record<ISODate, number>> {
  const supabase = await createClient();
  const { data } = await supabase.from("meal_entries").select("day, kcal, servings").gte("day", addDays(today, -(days - 1)));
  const out: Record<ISODate, number> = {};
  for (const e of data ?? []) out[e.day] = (out[e.day] ?? 0) + Number(e.kcal) * Number(e.servings);
  return out;
}

export type NutritionData = Awaited<ReturnType<typeof getNutritionData>>;
export type { Meal };
export type { MealEntry, SavedFood } from "./model";
