import "server-only";

import { cache } from "react";

import { getProfile } from "@/features/settings/queries";
import { requireUser } from "@/lib/auth";
import { addDays, diffInDays, todayIn, weekdayMondayFirst, type ISODate } from "@/lib/finance/dates";
import { fetchAll } from "@/lib/life/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { estimate1RM } from "./library";

export interface Exercise {
  id: string;
  name: string;
  muscle: string;
}

export interface RoutineExercise {
  id: string;
  exercise: Exercise;
  position: number;
  target_sets: number;
  target_reps: number;
}

export interface Routine {
  id: string;
  name: string;
  days: number[];
  color: string;
  position: number;
  exercises: RoutineExercise[];
}

export interface WorkoutSet {
  id: string;
  workout_id: string;
  exercise_id: string;
  weight: number;
  reps: number;
  is_warmup: boolean;
  created_at: string;
}

export interface WorkoutSummary {
  id: string;
  day: ISODate;
  name: string;
  routine_id: string | null;
  started_at: string;
  finished_at: string | null;
  sets: number;
  volume: number;
  exercises: number;
}

export interface ExerciseRecord {
  exercise: Exercise;
  bestWeight: number;
  best1RM: number;
  lastDay: ISODate;
  sessions: number;
}

const volumeOf = (sets: Pick<WorkoutSet, "weight" | "reps">[]) => sets.reduce((s, x) => s + x.weight * x.reps, 0);

const today = cache(async () => todayIn((await getProfile()).timezone));

async function loadCatalog() {
  const supabase = await createClient();
  const [exercises, routines, links] = await Promise.all([
    supabase.from("exercises").select("id, name, muscle").order("name"),
    supabase.from("routines").select("id, name, days, color, position").order("position").order("created_at"),
    supabase.from("routine_exercises").select("id, routine_id, exercise_id, position, target_sets, target_reps").order("position"),
  ]);
  if (exercises.error) throw new Error(exercises.error.message);
  if (routines.error) throw new Error(routines.error.message);
  if (links.error) throw new Error(links.error.message);

  const exerciseById = new Map(exercises.data.map((e) => [e.id, e]));
  const routineList: Routine[] = routines.data.map((r) => ({
    ...r,
    exercises: links.data
      .filter((l) => l.routine_id === r.id && exerciseById.has(l.exercise_id))
      .map((l) => ({ id: l.id, exercise: exerciseById.get(l.exercise_id)!, position: l.position, target_sets: l.target_sets, target_reps: l.target_reps })),
  }));
  return { exercises: exercises.data, exerciseById, routines: routineList };
}

/** Pantalla principal de entrenamiento. */
export async function getTrainingOverview() {
  await requireUser();
  const supabase = await createClient();
  const day = await today();
  const since = addDays(day, -365);

  const [catalog, workouts, weights] = await Promise.all([
    loadCatalog(),
    supabase
      .from("workouts")
      .select("id, day, name, routine_id, started_at, finished_at")
      .gte("day", since)
      .order("day", { ascending: false })
      .order("started_at", { ascending: false }),
    supabase.from("body_weights").select("day, weight").gte("day", addDays(day, -180)).order("day"),
  ]);
  if (workouts.error) throw new Error(workouts.error.message);

  const sets = await fetchAll<Omit<WorkoutSet, "id" | "created_at" | "is_warmup">>((from, to) =>
    supabase
      .from("workout_sets")
      .select("workout_id, exercise_id, weight, reps")
      .eq("is_warmup", false)
      .gte("created_at", `${since}T00:00:00Z`)
      .range(from, to),
  );
  const normalized = sets.map((s) => ({ ...s, weight: Number(s.weight) }));

  const setsByWorkout = new Map<string, typeof normalized>();
  for (const s of normalized) setsByWorkout.set(s.workout_id, [...(setsByWorkout.get(s.workout_id) ?? []), s]);

  const summaries: WorkoutSummary[] = workouts.data.map((w) => {
    const ws = setsByWorkout.get(w.id) ?? [];
    return { ...w, sets: ws.length, volume: volumeOf(ws), exercises: new Set(ws.map((s) => s.exercise_id)).size };
  });

  // Récords por ejercicio.
  const workoutDay = new Map(workouts.data.map((w) => [w.id, w.day]));
  const records = new Map<string, ExerciseRecord>();
  const sessionsByExercise = new Map<string, Set<string>>();
  for (const s of normalized) {
    const exercise = catalog.exerciseById.get(s.exercise_id);
    if (!exercise) continue;
    const d = workoutDay.get(s.workout_id) ?? day;
    sessionsByExercise.set(s.exercise_id, (sessionsByExercise.get(s.exercise_id) ?? new Set()).add(s.workout_id));
    const current = records.get(s.exercise_id);
    const e1rm = estimate1RM(s.weight, s.reps);
    records.set(s.exercise_id, {
      exercise,
      bestWeight: Math.max(current?.bestWeight ?? 0, s.weight),
      best1RM: Math.max(current?.best1RM ?? 0, e1rm),
      lastDay: current && current.lastDay > d ? current.lastDay : d,
      sessions: 0,
    });
  }
  for (const [id, r] of records) r.sessions = sessionsByExercise.get(id)?.size ?? 0;

  const weekStart = addDays(day, -weekdayMondayFirst(day));
  const thisWeek = summaries.filter((w) => w.day >= weekStart && w.sets > 0);

  // Series por grupo muscular esta semana y constancia de las últimas 12 semanas.
  const muscleSets = new Map<string, number>();
  for (const s of normalized) {
    if ((workoutDay.get(s.workout_id) ?? "") < weekStart) continue;
    const muscle = catalog.exerciseById.get(s.exercise_id)?.muscle;
    if (muscle) muscleSets.set(muscle, (muscleSets.get(muscle) ?? 0) + 1);
  }
  const heat: Record<string, number> = {};
  for (const w of summaries) if (w.sets > 0) heat[w.day] = (heat[w.day] ?? 0) + w.sets;
  const trainedDays = [...new Set(summaries.filter((w) => w.sets > 0).map((w) => w.day))].sort().reverse();
  let streak = 0;
  for (let i = 0, cursor = day; i < trainedDays.length + 1 && streak < 400; i++) {
    // Racha: entrenos seguidos sin pasar más de 2 días de descanso entre uno y otro.
    const found = trainedDays.find((d) => d <= cursor && diffInDays(d, cursor) <= 2);
    if (!found) break;
    streak++;
    cursor = addDays(found, -1);
  }

  return {
    today: day,
    routines: catalog.routines,
    exercises: catalog.exercises,
    workouts: summaries,
    inProgress: summaries.find((w) => !w.finished_at && w.day >= addDays(day, -1)) ?? null,
    week: {
      start: weekStart,
      days: new Set(thisWeek.map((w) => weekdayMondayFirst(w.day))),
      count: new Set(thisWeek.map((w) => w.day)).size,
      volume: thisWeek.reduce((s, w) => s + w.volume, 0),
    },
    weekMuscles: [...muscleSets.entries()].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets),
    heat,
    streak,
    records: [...records.values()].sort((a, b) => b.best1RM - a.best1RM),
    bodyWeights: (weights.data ?? []).map((w) => ({ day: w.day, weight: Number(w.weight) })),
  };
}

/** Rutina con sus ejercicios (para editarla). */
export async function getRoutine(id: string) {
  await requireUser();
  const catalog = await loadCatalog();
  const routine = catalog.routines.find((r) => r.id === id);
  return routine ? { routine, exercises: catalog.exercises } : null;
}

export interface SessionBlock {
  exercise: Exercise;
  target: { sets: number; reps: number } | null;
  sets: WorkoutSet[];
  /** Series de la última vez que hiciste este ejercicio (antes de esta sesión). */
  previous: { weight: number; reps: number }[];
  previousDay: ISODate | null;
  /** Mejor peso antes de esta sesión (para detectar récords). */
  bestBefore: number;
}

/** Sesión de entrenamiento: bloques por ejercicio con lo de la última vez. */
export async function getWorkoutSession(id: string) {
  await requireUser();
  const supabase = await createClient();
  const [{ data: workout }, catalog] = await Promise.all([
    supabase.from("workouts").select("id, day, name, notes, routine_id, started_at, finished_at").eq("id", id).maybeSingle(),
    loadCatalog(),
  ]);
  if (!workout) return null;

  const { data: setRows, error } = await supabase
    .from("workout_sets")
    .select("id, workout_id, exercise_id, weight, reps, is_warmup, created_at")
    .eq("workout_id", id)
    .order("created_at");
  if (error) throw new Error(error.message);
  const sets = setRows.map((s) => ({ ...s, weight: Number(s.weight) }));

  const routine = catalog.routines.find((r) => r.id === workout.routine_id);
  const order: { exercise: Exercise; target: SessionBlock["target"] }[] = (routine?.exercises ?? []).map((re) => ({
    exercise: re.exercise,
    target: { sets: re.target_sets, reps: re.target_reps },
  }));
  for (const s of sets) {
    if (!order.some((o) => o.exercise.id === s.exercise_id)) {
      const exercise = catalog.exerciseById.get(s.exercise_id);
      if (exercise) order.push({ exercise, target: null });
    }
  }

  // Historial anterior de esos ejercicios (última sesión y mejor peso).
  const exerciseIds = order.map((o) => o.exercise.id);
  const history =
    exerciseIds.length === 0
      ? []
      : await fetchAll((from, to) =>
          supabase
            .from("workout_sets")
            .select("workout_id, exercise_id, weight, reps, created_at")
            .in("exercise_id", exerciseIds)
            .neq("workout_id", id)
            .eq("is_warmup", false)
            .lt("created_at", workout.started_at)
            .order("created_at", { ascending: false })
            .range(from, to),
        );

  const historyWorkoutIds = [...new Set(history.map((h) => h.workout_id))];
  const { data: historyWorkouts } =
    historyWorkoutIds.length > 0
      ? await supabase.from("workouts").select("id, day").in("id", historyWorkoutIds)
      : { data: [] as { id: string; day: string }[] };
  const dayOf = new Map((historyWorkouts ?? []).map((w) => [w.id, w.day]));

  const blocks: SessionBlock[] = order.map(({ exercise, target }) => {
    const past = history.filter((h) => h.exercise_id === exercise.id);
    const lastWorkout = past[0]?.workout_id;
    const previous = past
      .filter((h) => h.workout_id === lastWorkout)
      .reverse()
      .map((h) => ({ weight: Number(h.weight), reps: h.reps }));
    return {
      exercise,
      target,
      sets: sets.filter((s) => s.exercise_id === exercise.id),
      previous,
      previousDay: lastWorkout ? (dayOf.get(lastWorkout) ?? null) : null,
      bestBefore: past.reduce((m, h) => Math.max(m, Number(h.weight)), 0),
    };
  });

  return { workout, blocks, exercises: catalog.exercises, routine: routine ?? null };
}

/** Historial de un ejercicio: mejor serie por sesión. */
export async function getExerciseHistory(id: string) {
  await requireUser();
  const supabase = await createClient();
  const { data: exercise } = await supabase.from("exercises").select("id, name, muscle").eq("id", id).maybeSingle();
  if (!exercise) return null;

  const sets = await fetchAll((from, to) =>
    supabase
      .from("workout_sets")
      .select("workout_id, weight, reps, created_at")
      .eq("exercise_id", id)
      .eq("is_warmup", false)
      .order("created_at")
      .range(from, to),
  );
  const ids = [...new Set(sets.map((s) => s.workout_id))];
  const { data: workouts } =
    ids.length > 0 ? await supabase.from("workouts").select("id, day, name").in("id", ids) : { data: [] as { id: string; day: string; name: string }[] };
  const byId = new Map((workouts ?? []).map((w) => [w.id, w]));

  const sessions = ids
    .map((wid) => {
      const ws = sets.filter((s) => s.workout_id === wid).map((s) => ({ weight: Number(s.weight), reps: s.reps }));
      const best = ws.reduce((b, s) => (estimate1RM(s.weight, s.reps) > estimate1RM(b.weight, b.reps) ? s : b), ws[0]!);
      const w = byId.get(wid);
      return {
        workoutId: wid,
        day: w?.day ?? "",
        name: w?.name ?? "",
        sets: ws,
        best,
        e1rm: estimate1RM(best.weight, best.reps),
        volume: volumeOf(ws),
      };
    })
    .sort((a, b) => a.day.localeCompare(b.day));

  return { exercise, sessions };
}
