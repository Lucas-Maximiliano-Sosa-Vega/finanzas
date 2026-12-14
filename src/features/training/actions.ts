"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getProfile } from "@/features/settings/queries";
import { failure, fromDbError, success, uuid, type ActionState } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { diffInDays, todayIn } from "@/lib/finance/dates";
import { isMissingSchema } from "@/lib/life/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { MUSCLE_VALUES, ROUTINE_COLORS, ROUTINE_TEMPLATES, libraryMuscle } from "./library";

const MISSING = failure("Falta aplicar la migración de entrenamiento en Supabase.");
const dbError = (error: { code?: string; message: string }) =>
  isMissingSchema(error) ? MISSING : fromDbError(error, { foreignKey: "Ese ejercicio tiene historial: no se puede borrar." });

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function todayForUser() {
  return todayIn((await getProfile()).timezone);
}

/** Devuelve los ids de los ejercicios (por nombre), creando los que falten. */
async function ensureExercises(supabase: Supabase, names: string[]) {
  const unique = [...new Set(names)];
  const { data: existing, error } = await supabase.from("exercises").select("id, name").in("name", unique);
  if (error) throw error;
  const have = new Map(existing.map((e) => [e.name, e.id]));
  const missing = unique.filter((n) => !have.has(n));
  if (missing.length > 0) {
    const { data: created, error: insertError } = await supabase
      .from("exercises")
      .insert(missing.map((name) => ({ name, muscle: libraryMuscle(name) })))
      .select("id, name");
    if (insertError) throw insertError;
    for (const e of created) have.set(e.name, e.id);
  }
  return have;
}

/* -------------------------------------------------------------------------- */
/* Ejercicios                                                                 */
/* -------------------------------------------------------------------------- */

const exerciseSchema = z.object({
  name: z.string().trim().min(1, { error: "Ponle un nombre" }).max(80),
  muscle: z.enum(MUSCLE_VALUES),
});

/** Crea (o reutiliza) un ejercicio y devuelve su id. */
export async function ensureExercise(input: unknown): Promise<ActionState & { id?: string }> {
  await requireUser();
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Datos inválidos");

  const supabase = await createClient();
  const { data: existing, error } = await supabase.from("exercises").select("id").ilike("name", parsed.data.name).limit(1);
  if (error) return dbError(error);
  if (existing[0]) return { ...success("Listo"), id: existing[0].id };

  const { data, error: insertError } = await supabase.from("exercises").insert(parsed.data).select("id").single();
  if (insertError) return dbError(insertError);
  return { ...success("Ejercicio creado"), id: data.id };
}

/* -------------------------------------------------------------------------- */
/* Rutinas                                                                    */
/* -------------------------------------------------------------------------- */

export async function createRoutineFromTemplate(key: string): Promise<ActionState> {
  await requireUser();
  const template = ROUTINE_TEMPLATES.find((t) => t.key === key);
  if (!template) return failure("Plantilla inválida");

  const supabase = await createClient();
  try {
    const ids = await ensureExercises(
      supabase,
      template.routines.flatMap((r) => r.exercises.map(([name]) => name)),
    );
    const { data: last } = await supabase.from("routines").select("position").order("position", { ascending: false }).limit(1);
    let position = (last?.[0]?.position ?? 0) + 1;

    for (const r of template.routines) {
      const { data: routine, error } = await supabase
        .from("routines")
        .insert({ name: r.name, days: r.days, color: r.color, position: position++ })
        .select("id")
        .single();
      if (error) throw error;
      const { error: linkError } = await supabase.from("routine_exercises").insert(
        r.exercises.map(([name, sets, reps], index) => ({
          routine_id: routine.id,
          exercise_id: ids.get(name)!,
          position: index + 1,
          target_sets: sets,
          target_reps: reps,
        })),
      );
      if (linkError) throw linkError;
    }
  } catch (error) {
    return dbError(error as { code?: string; message: string });
  }

  refresh();
  return success(`Rutinas "${template.label}" creadas`);
}

/** Rutina vacía y te lleva a editarla. */
export async function createEmptyRoutine(): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { data: all } = await supabase.from("routines").select("position");
  const count = all?.length ?? 0;
  const { data, error } = await supabase
    .from("routines")
    .insert({
      name: `Rutina ${count + 1}`,
      days: [],
      color: ROUTINE_COLORS[count % ROUTINE_COLORS.length]!,
      position: Math.max(0, ...(all ?? []).map((r) => r.position)) + 1,
    })
    .select("id")
    .single();
  if (error) return dbError(error);
  redirect(`/entrenamiento/rutina/${data.id}`);
}

const routineSchema = z.object({
  name: z.string().trim().min(1, { error: "Ponle un nombre" }).max(60).optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function updateRoutine(id: string, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = routineSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return failure("Datos inválidos");
  const values = { ...parsed.data, ...(parsed.data.days ? { days: [...new Set(parsed.data.days)].sort() } : {}) };

  const supabase = await createClient();
  const { error } = await supabase.from("routines").update(values).eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Rutina guardada");
}

export async function deleteRoutine(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Rutina inválida");
  const supabase = await createClient();
  const { error } = await supabase.from("routines").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Rutina eliminada (tu historial se conserva)");
}

export async function addRoutineExercise(routineId: string, exerciseId: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(routineId).success || !uuid.safeParse(exerciseId).success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("routine_exercises")
    .select("position")
    .eq("routine_id", routineId)
    .order("position", { ascending: false })
    .limit(1);
  const { error } = await supabase
    .from("routine_exercises")
    .insert({ routine_id: routineId, exercise_id: exerciseId, position: (last?.[0]?.position ?? 0) + 1 });
  if (error) return dbError(error);
  refresh();
  return success("Ejercicio agregado");
}

const targetSchema = z.object({
  target_sets: z.number().int().min(1).max(20).optional(),
  target_reps: z.number().int().min(1).max(300).optional(),
});

export async function updateRoutineExercise(id: string, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = targetSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { error } = await supabase.from("routine_exercises").update(parsed.data).eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Guardado");
}

export async function moveRoutineExercise(id: string, direction: -1 | 1): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { data: row } = await supabase.from("routine_exercises").select("routine_id").eq("id", id).maybeSingle();
  if (!row) return failure("No encontrado");
  const { data: list, error } = await supabase
    .from("routine_exercises")
    .select("id, position")
    .eq("routine_id", row.routine_id)
    .order("position")
    .order("created_at");
  if (error) return dbError(error);

  const index = list.findIndex((r) => r.id === id);
  const other = list[index + direction];
  if (!other) return success("Listo");
  const ordered = [...list];
  [ordered[index], ordered[index + direction]] = [other, ordered[index]!];
  await Promise.all(ordered.map((r, i) => supabase.from("routine_exercises").update({ position: i + 1 }).eq("id", r.id)));
  refresh();
  return success("Orden actualizado");
}

export async function removeRoutineExercise(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Datos inválidos");
  const supabase = await createClient();
  const { error } = await supabase.from("routine_exercises").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Ejercicio quitado de la rutina");
}

/* -------------------------------------------------------------------------- */
/* Sesiones                                                                   */
/* -------------------------------------------------------------------------- */

/** Empieza un entrenamiento hoy (de una rutina o libre) y abre la sesión. */
export async function startWorkout(routineId: string | null): Promise<ActionState> {
  await requireUser();
  if (routineId !== null && !uuid.safeParse(routineId).success) return failure("Rutina inválida");
  const supabase = await createClient();
  const day = await todayForUser();

  let name = "Entreno libre";
  if (routineId) {
    const { data: routine } = await supabase.from("routines").select("name").eq("id", routineId).maybeSingle();
    if (!routine) return failure("Rutina no encontrada");
    name = routine.name;
  }

  const { data, error } = await supabase.from("workouts").insert({ day, routine_id: routineId, name }).select("id").single();
  if (error) return dbError(error);
  redirect(`/entrenamiento/sesion/${data.id}`);
}

const setSchema = z.object({
  weight: z.number().min(0).max(999.99),
  reps: z.number().int().min(1).max(999),
  warmup: z.boolean().optional(),
});

export async function addSet(workoutId: string, exerciseId: string, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = setSchema.safeParse(input);
  if (!uuid.safeParse(workoutId).success || !uuid.safeParse(exerciseId).success || !parsed.success) {
    return failure("Revisa el peso y las repeticiones");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("workout_sets").insert({
    workout_id: workoutId,
    exercise_id: exerciseId,
    weight: Math.round(parsed.data.weight * 100) / 100,
    reps: parsed.data.reps,
    is_warmup: parsed.data.warmup ?? false,
  });
  if (error) return dbError(error);
  refresh();
  return success("Serie guardada");
}

export async function updateSet(id: string, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = setSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return failure("Revisa el peso y las repeticiones");
  const supabase = await createClient();
  const { warmup, ...values } = parsed.data;
  const { error } = await supabase
    .from("workout_sets")
    .update({ ...values, ...(warmup === undefined ? {} : { is_warmup: warmup }) })
    .eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Serie actualizada");
}

export async function deleteSet(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Serie inválida");
  const supabase = await createClient();
  const { error } = await supabase.from("workout_sets").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Serie borrada");
}

export async function finishWorkout(id: string, notes: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Entrenamiento inválido");
  const supabase = await createClient();
  const { error } = await supabase
    .from("workouts")
    .update({ finished_at: new Date().toISOString(), notes: notes.trim().slice(0, 500) || null })
    .eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("¡Entrenamiento terminado! 💪");
}

export async function reopenWorkout(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Entrenamiento inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("workouts").update({ finished_at: null }).eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Entrenamiento reabierto");
}

export async function deleteWorkout(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Entrenamiento inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("workouts").delete().eq("id", id);
  if (error) return dbError(error);
  refresh();
  return success("Entrenamiento eliminado");
}

/* -------------------------------------------------------------------------- */
/* Peso corporal                                                              */
/* -------------------------------------------------------------------------- */

export async function saveBodyWeight(weight: number, day?: string): Promise<ActionState> {
  await requireUser();
  if (!(weight >= 20 && weight <= 400)) return failure("Peso inválido");
  const today = await todayForUser();
  const date = day ?? today;
  if (!z.iso.date().safeParse(date).success || diffInDays(date, today) < 0) return failure("Día inválido");

  const supabase = await createClient();
  const { error } = await supabase
    .from("body_weights")
    .upsert({ day: date, weight: Math.round(weight * 100) / 100 }, { onConflict: "user_id,day" });
  if (error) return dbError(error);
  refresh();
  return success("Peso guardado");
}
