/** Grupos musculares (mismos valores que la base de datos). */
export const MUSCLES = [
  { value: "pecho", label: "Pecho", emoji: "🛡️" },
  { value: "espalda", label: "Espalda", emoji: "🪽" },
  { value: "hombros", label: "Hombros", emoji: "🤷" },
  { value: "biceps", label: "Bíceps", emoji: "💪" },
  { value: "triceps", label: "Tríceps", emoji: "🦾" },
  { value: "piernas", label: "Piernas", emoji: "🦵" },
  { value: "gluteos", label: "Glúteos", emoji: "🍑" },
  { value: "core", label: "Core", emoji: "🧱" },
  { value: "cardio", label: "Cardio", emoji: "🏃" },
  { value: "full", label: "Cuerpo completo", emoji: "🏋️" },
  { value: "otro", label: "Otro", emoji: "✨" },
] as const;

export type Muscle = (typeof MUSCLES)[number]["value"];
export const MUSCLE_VALUES = MUSCLES.map((m) => m.value) as [Muscle, ...Muscle[]];
export const muscleLabel = (value: string) => MUSCLES.find((m) => m.value === value)?.label ?? "Otro";
export const muscleEmoji = (value: string) => MUSCLES.find((m) => m.value === value)?.emoji ?? "✨";

/** Biblioteca: se agregan a tu lista con un toque. */
export const EXERCISE_LIBRARY: { name: string; muscle: Muscle }[] = [
  { name: "Press banca con barra", muscle: "pecho" },
  { name: "Press inclinado con barra", muscle: "pecho" },
  { name: "Press con mancuernas", muscle: "pecho" },
  { name: "Press inclinado con mancuernas", muscle: "pecho" },
  { name: "Aperturas con mancuernas", muscle: "pecho" },
  { name: "Cruce de poleas", muscle: "pecho" },
  { name: "Pec deck", muscle: "pecho" },
  { name: "Press de pecho en máquina", muscle: "pecho" },
  { name: "Fondos en paralelas", muscle: "pecho" },
  { name: "Flexiones", muscle: "pecho" },
  { name: "Dominadas", muscle: "espalda" },
  { name: "Jalón al pecho", muscle: "espalda" },
  { name: "Remo con barra", muscle: "espalda" },
  { name: "Remo con mancuerna", muscle: "espalda" },
  { name: "Remo en polea baja", muscle: "espalda" },
  { name: "Remo en máquina", muscle: "espalda" },
  { name: "Peso muerto", muscle: "espalda" },
  { name: "Pullover en polea", muscle: "espalda" },
  { name: "Hiperextensiones", muscle: "espalda" },
  { name: "Press militar con barra", muscle: "hombros" },
  { name: "Press de hombros con mancuernas", muscle: "hombros" },
  { name: "Elevaciones laterales", muscle: "hombros" },
  { name: "Elevaciones frontales", muscle: "hombros" },
  { name: "Pájaros (deltoide posterior)", muscle: "hombros" },
  { name: "Face pull", muscle: "hombros" },
  { name: "Encogimientos", muscle: "hombros" },
  { name: "Curl con barra", muscle: "biceps" },
  { name: "Curl con mancuernas", muscle: "biceps" },
  { name: "Curl martillo", muscle: "biceps" },
  { name: "Curl predicador", muscle: "biceps" },
  { name: "Curl en polea", muscle: "biceps" },
  { name: "Extensión de tríceps en polea", muscle: "triceps" },
  { name: "Press francés", muscle: "triceps" },
  { name: "Extensión sobre la cabeza", muscle: "triceps" },
  { name: "Press cerrado", muscle: "triceps" },
  { name: "Fondos en banco", muscle: "triceps" },
  { name: "Patada de tríceps", muscle: "triceps" },
  { name: "Sentadilla con barra", muscle: "piernas" },
  { name: "Sentadilla frontal", muscle: "piernas" },
  { name: "Sentadilla hack", muscle: "piernas" },
  { name: "Prensa de piernas", muscle: "piernas" },
  { name: "Sentadilla búlgara", muscle: "piernas" },
  { name: "Zancadas", muscle: "piernas" },
  { name: "Extensión de cuádriceps", muscle: "piernas" },
  { name: "Curl femoral", muscle: "piernas" },
  { name: "Peso muerto rumano", muscle: "piernas" },
  { name: "Gemelos de pie", muscle: "piernas" },
  { name: "Gemelos sentado", muscle: "piernas" },
  { name: "Hip thrust", muscle: "gluteos" },
  { name: "Puente de glúteo", muscle: "gluteos" },
  { name: "Patada de glúteo en polea", muscle: "gluteos" },
  { name: "Abductores en máquina", muscle: "gluteos" },
  { name: "Plancha (segundos)", muscle: "core" },
  { name: "Crunch abdominal", muscle: "core" },
  { name: "Elevación de piernas", muscle: "core" },
  { name: "Rueda abdominal", muscle: "core" },
  { name: "Crunch en polea", muscle: "core" },
  { name: "Russian twist", muscle: "core" },
  { name: "Cinta (minutos)", muscle: "cardio" },
  { name: "Bicicleta (minutos)", muscle: "cardio" },
  { name: "Elíptica (minutos)", muscle: "cardio" },
  { name: "Escaladora (minutos)", muscle: "cardio" },
  { name: "Remo ergómetro (minutos)", muscle: "cardio" },
  { name: "Saltar la soga (minutos)", muscle: "cardio" },
  { name: "Burpees", muscle: "full" },
  { name: "Clean and press", muscle: "full" },
];

export const libraryMuscle = (name: string): Muscle =>
  EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === name.toLowerCase())?.muscle ?? "otro";

type TemplateExercise = [name: string, sets: number, reps: number];

/** Rutinas listas: crean ejercicios y días con un toque. */
export const ROUTINE_TEMPLATES: {
  key: string;
  label: string;
  description: string;
  routines: { name: string; days: number[]; color: string; exercises: TemplateExercise[] }[];
}[] = [
  {
    key: "ppl",
    label: "Push · Pull · Legs",
    description: "6 días: empuje, tirón y pierna, dos veces por semana.",
    routines: [
      {
        name: "Push (empuje)",
        days: [0, 3],
        color: "#ef4444",
        exercises: [
          ["Press banca con barra", 4, 8],
          ["Press inclinado con mancuernas", 3, 10],
          ["Press militar con barra", 3, 8],
          ["Elevaciones laterales", 3, 12],
          ["Extensión de tríceps en polea", 3, 12],
          ["Fondos en paralelas", 3, 10],
        ],
      },
      {
        name: "Pull (tirón)",
        days: [1, 4],
        color: "#3b82f6",
        exercises: [
          ["Dominadas", 4, 8],
          ["Remo con barra", 4, 8],
          ["Remo en polea baja", 3, 10],
          ["Face pull", 3, 15],
          ["Curl con barra", 3, 10],
          ["Curl martillo", 3, 12],
        ],
      },
      {
        name: "Legs (pierna)",
        days: [2, 5],
        color: "#22c55e",
        exercises: [
          ["Sentadilla con barra", 4, 8],
          ["Peso muerto rumano", 3, 10],
          ["Prensa de piernas", 3, 12],
          ["Curl femoral", 3, 12],
          ["Extensión de cuádriceps", 3, 12],
          ["Gemelos de pie", 4, 15],
        ],
      },
    ],
  },
  {
    key: "upper-lower",
    label: "Torso · Pierna",
    description: "4 días: torso y pierna, dos veces por semana.",
    routines: [
      {
        name: "Torso",
        days: [0, 3],
        color: "#f97316",
        exercises: [
          ["Press banca con barra", 4, 8],
          ["Remo con barra", 4, 8],
          ["Press de hombros con mancuernas", 3, 10],
          ["Jalón al pecho", 3, 10],
          ["Curl con mancuernas", 3, 12],
          ["Extensión de tríceps en polea", 3, 12],
        ],
      },
      {
        name: "Pierna",
        days: [1, 4],
        color: "#22c55e",
        exercises: [
          ["Sentadilla con barra", 4, 8],
          ["Peso muerto rumano", 3, 10],
          ["Prensa de piernas", 3, 12],
          ["Curl femoral", 3, 12],
          ["Gemelos de pie", 4, 15],
          ["Crunch abdominal", 3, 15],
        ],
      },
    ],
  },
  {
    key: "full-body",
    label: "Cuerpo completo",
    description: "3 días (lun, mié, vie): ideal si recién empiezas.",
    routines: [
      {
        name: "Full body",
        days: [0, 2, 4],
        color: "#a855f7",
        exercises: [
          ["Sentadilla con barra", 3, 8],
          ["Press banca con barra", 3, 8],
          ["Remo con barra", 3, 8],
          ["Press militar con barra", 3, 10],
          ["Curl femoral", 3, 12],
          ["Plancha (segundos)", 3, 45],
        ],
      },
    ],
  },
];

export const ROUTINE_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#64748b"];

/** Fuerza estimada a 1 repetición (fórmula de Epley). */
export const estimate1RM = (weight: number, reps: number) => (reps === 1 ? weight : weight * (1 + reps / 30));

/** El cardio usa "reps" como minutos; la plancha, como segundos. */
export function repsUnit(exerciseName: string, muscle: string): string {
  if (/segundos/i.test(exerciseName)) return "seg";
  if (muscle === "cardio" || /minutos/i.test(exerciseName)) return "min";
  return "reps";
}
