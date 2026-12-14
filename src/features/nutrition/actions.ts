"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { getProfile } from "@/features/settings/queries";
import { failure, fromDbError, success, uuid, type ActionState } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { diffInDays, todayIn } from "@/lib/finance/dates";
import { isMissingSchema } from "@/lib/life/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { MEAL_VALUES } from "./foods";

const MISSING = failure("Falta aplicar la migración de nutrición en Supabase.");
const dbError = (error: { code?: string; message: string }) => (isMissingSchema(error) ? MISSING : fromDbError(error));

const macro = z.number().min(0).max(9999);

const entrySchema = z.object({
  day: z.iso.date(),
  meal: z.enum(MEAL_VALUES),
  name: z.string().trim().min(1, { error: "Ponle un nombre" }).max(80),
  serving: z.string().trim().max(40).nullable().optional(),
  servings: z.number().positive().max(50),
  kcal: macro,
  protein: macro,
  carbs: macro,
  fat: macro,
  save_food: z.boolean().optional(),
});

async function checkDay(day: string) {
  const diff = diffInDays(day, todayIn((await getProfile()).timezone));
  return diff >= 0 && diff <= 730;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export async function addMealEntry(input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Datos inválidos");
  const { save_food, ...e } = parsed.data;
  if (!(await checkDay(e.day))) return failure("Día inválido");

  const values = { ...e, serving: e.serving || null, kcal: round1(e.kcal), protein: round1(e.protein), carbs: round1(e.carbs), fat: round1(e.fat) };
  const supabase = await createClient();
  const { error } = await supabase.from("meal_entries").insert(values);
  if (error) return dbError(error);

  if (save_food) {
    await supabase.from("foods").upsert(
      { name: values.name, serving: values.serving ?? "1 porción", kcal: values.kcal, protein: values.protein, carbs: values.carbs, fat: values.fat },
      { onConflict: "user_id,name" },
    );
  }
  refresh();
  return success(`${values.name} agregado`);
}

const updateSchema = z.object({ servings: z.number().positive().max(50).optional(), meal: z.enum(MEAL_VALUES).optional() });

export async function updateMealEntry(id: string, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = updateSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { error } = await supabase.from("meal_entries").update(parsed.data).eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Actualizado");
}

export async function deleteMealEntry(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { error } = await supabase.from("meal_entries").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Quitado");
}

/** Copia lo que comiste un día (o una comida) a otro día. */
export async function copyMeals(fromDay: string, toDay: string, meal?: string): Promise<ActionState> {
  await requireUser();
  if (!z.iso.date().safeParse(fromDay).success || !(await checkDay(toDay))) return failure("Día inválido");
  if (meal !== undefined && !z.enum(MEAL_VALUES).safeParse(meal).success) return failure("Comida inválida");

  const supabase = await createClient();
  let query = supabase.from("meal_entries").select("meal, name, serving, servings, kcal, protein, carbs, fat").eq("day", fromDay);
  if (meal) query = query.eq("meal", meal as (typeof MEAL_VALUES)[number]);
  const { data, error } = await query;
  if (error) return dbError(error);
  if (data.length === 0) return failure("No hay nada para copiar");

  const { error: insertError } = await supabase.from("meal_entries").insert(data.map((e) => ({ ...e, day: toDay })));
  if (insertError) return dbError(insertError);
  refresh();
  return success(`${data.length} ${data.length === 1 ? "alimento copiado" : "alimentos copiados"}`);
}

const goalsSchema = z.object({
  kcal: z.number().int().min(800).max(8000),
  protein_g: z.number().int().min(0).max(600),
  carbs_g: z.number().int().min(0).max(1500),
  fat_g: z.number().int().min(0).max(400),
});

export async function saveNutritionGoals(input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = goalsSchema.safeParse(input);
  if (!parsed.success) return failure("Revisa las metas");
  const supabase = await createClient();
  const { error } = await supabase
    .from("nutrition_goals")
    .upsert({ ...parsed.data, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return dbError(error);
  refresh();
  return success("Metas guardadas");
}

export async function deleteFood(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { error } = await supabase.from("foods").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Alimento borrado");
}
