"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { getProfile } from "@/features/settings/queries";
import { failure, fromDbError, success, uuid, type ActionState } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { diffInDays, todayIn } from "@/lib/finance/dates";
import { isMissingSchema } from "@/lib/life/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { HABIT_TEMPLATES } from "./templates";

const MISSING = failure("Falta aplicar la migración de hábitos en Supabase.");

const habitSchema = z.object({
  name: z.string().trim().min(1, { error: "Ponle un nombre" }).max(60, { error: "Máximo 60 caracteres" }),
  emoji: z.string().min(1).max(16),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  unit: z.string().trim().min(1).max(16).nullable(),
  target: z.number().positive({ error: "La meta debe ser mayor que 0" }).max(100_000_000),
  steps: z.array(z.number().positive().max(100_000_000)).min(1).max(4),
  goal: z.enum(["at_least", "at_most"]),
  days: z.array(z.number().int().min(0).max(6)).min(1, { error: "Elige al menos un día" }).max(7),
  time_of_day: z.enum(["any", "morning", "afternoon", "night"]),
});

const daySchema = z.iso.date();
const amountSchema = z.number().positive().max(100_000_000);

/** Valida el día: formato correcto y no en el futuro (según tu zona horaria). */
async function checkDay(day: string): Promise<boolean> {
  if (!daySchema.safeParse(day).success) return false;
  const profile = await getProfile();
  const diff = diffInDays(day, todayIn(profile.timezone));
  return diff >= 0 && diff <= 730;
}

function normalize(input: z.output<typeof habitSchema>) {
  const check = input.unit === null;
  return {
    ...input,
    target: check ? 1 : Math.round(input.target * 100) / 100,
    steps: check ? [1] : [...new Set(input.steps.map((s) => Math.round(s * 100) / 100))].sort((a, b) => a - b),
    days: [...new Set(input.days)].sort((a, b) => a - b),
  };
}

export async function saveHabit(input: unknown, id?: string): Promise<ActionState> {
  await requireUser();
  const parsed = habitSchema.safeParse(input);
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Revisa los datos");
  if (id !== undefined && !uuid.safeParse(id).success) return failure("Hábito inválido");

  const values = normalize(parsed.data);
  const supabase = await createClient();

  if (id) {
    const { error } = await supabase.from("habits").update(values).eq("id", id);
    if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
    refresh();
    return success("Hábito actualizado");
  }

  const { data: last } = await supabase.from("habits").select("position").order("position", { ascending: false }).limit(1);
  const { error } = await supabase.from("habits").insert({ ...values, position: (last?.[0]?.position ?? 0) + 1 });
  if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
  refresh();
  return success(`${values.emoji} ${values.name} creado`);
}

export async function createHabitFromTemplate(index: number): Promise<ActionState> {
  const template = HABIT_TEMPLATES[index];
  if (!template) return failure("Plantilla inválida");
  return saveHabit(template);
}

export async function addHabitLog(habitId: string, day: string, amount: number): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(habitId).success || !amountSchema.safeParse(amount).success) return failure("Datos inválidos");
  if (!(await checkDay(day))) return failure("Día inválido");

  const supabase = await createClient();
  const { error } = await supabase.from("habit_logs").insert({ habit_id: habitId, day, amount });
  if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
  refresh();
  return success("Registrado");
}

/** Deshace el último toque de ese día. */
export async function undoHabitLog(habitId: string, day: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(habitId).success || !daySchema.safeParse(day).success) return failure("Datos inválidos");

  const supabase = await createClient();
  const { data } = await supabase
    .from("habit_logs")
    .select("id")
    .eq("habit_id", habitId)
    .eq("day", day)
    .order("created_at", { ascending: false })
    .limit(1);
  const last = data?.[0];
  if (!last) return failure("No hay nada que deshacer");

  const { error } = await supabase.from("habit_logs").delete().eq("id", last.id);
  if (error) return fromDbError(error);
  refresh();
  return success("Deshecho");
}

/** Reemplaza el total del día por un valor exacto (0 = borrar). */
export async function setHabitValue(habitId: string, day: string, value: number): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(habitId).success || !(value >= 0 && value <= 100_000_000)) return failure("Datos inválidos");
  if (!(await checkDay(day))) return failure("Día inválido");

  const supabase = await createClient();
  const { error: deleteError } = await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("day", day);
  if (deleteError) return isMissingSchema(deleteError) ? MISSING : fromDbError(deleteError);
  if (value > 0) {
    const { error } = await supabase.from("habit_logs").insert({ habit_id: habitId, day, amount: value });
    if (error) return fromDbError(error);
  }
  refresh();
  return success("Guardado");
}

export async function saveHabitNote(habitId: string, day: string, note: string): Promise<ActionState> {
  await requireUser();
  const text = note.trim().slice(0, 500);
  if (!uuid.safeParse(habitId).success) return failure("Datos inválidos");
  if (!(await checkDay(day))) return failure("Día inválido");

  const supabase = await createClient();
  const { error } = await supabase
    .from("habit_days")
    .upsert({ habit_id: habitId, day, note: text || null, updated_at: new Date().toISOString() }, { onConflict: "habit_id,day" });
  if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
  refresh();
  return success(text ? "Nota guardada" : "Nota borrada");
}

export async function setHabitSkipped(habitId: string, day: string, skipped: boolean): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(habitId).success) return failure("Datos inválidos");
  if (!(await checkDay(day))) return failure("Día inválido");

  const supabase = await createClient();
  const { error } = await supabase
    .from("habit_days")
    .upsert({ habit_id: habitId, day, skipped, updated_at: new Date().toISOString() }, { onConflict: "habit_id,day" });
  if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
  refresh();
  return success(skipped ? "Día saltado: tu racha sigue intacta" : "Día reactivado");
}

export async function archiveHabit(id: string, archived: boolean): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Hábito inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("habits").update({ is_archived: archived }).eq("id", id);
  if (error) return fromDbError(error);
  refresh();
  return success(archived ? "Hábito archivado" : "Hábito reactivado");
}

export async function deleteHabit(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Hábito inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("habits").delete().eq("id", id);
  if (error) return fromDbError(error);
  refresh();
  return success("Hábito eliminado");
}

/** Sube o baja un hábito en la lista. */
export async function moveHabit(id: string, direction: -1 | 1): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Hábito inválido");
  const supabase = await createClient();
  const { data, error } = await supabase.from("habits").select("id, position").eq("is_archived", false).order("position").order("created_at");
  if (error) return fromDbError(error);

  const index = data.findIndex((h) => h.id === id);
  const other = data[index + direction];
  if (index < 0 || !other) return success("Listo");
  const ordered = [...data];
  [ordered[index], ordered[index + direction]] = [other, ordered[index]!];
  await Promise.all(ordered.map((h, i) => supabase.from("habits").update({ position: i + 1 }).eq("id", h.id)));
  refresh();
  return success("Orden actualizado");
}

const checkinSchema = z.object({
  mood: z.number().int().min(1).max(5).nullable().optional(),
  energy: z.number().int().min(1).max(5).nullable().optional(),
});

export async function saveCheckin(day: string, values: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = checkinSchema.safeParse(values);
  if (!parsed.success) return failure("Datos inválidos");
  if (!(await checkDay(day))) return failure("Día inválido");

  const supabase = await createClient();
  const { error } = await supabase
    .from("daily_checkins")
    .upsert({ day, ...parsed.data, updated_at: new Date().toISOString() }, { onConflict: "user_id,day" });
  if (error) return isMissingSchema(error) ? MISSING : fromDbError(error);
  refresh();
  return success("Guardado");
}
