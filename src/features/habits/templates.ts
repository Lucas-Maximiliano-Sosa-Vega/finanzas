import type { Habit } from "./model";

export type HabitInputShape = Pick<Habit, "name" | "emoji" | "color" | "unit" | "target" | "steps" | "goal" | "days" | "time_of_day">;

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [0, 1, 2, 3, 4];

/** Plantillas: se crean con un toque, sin escribir nada. */
export const HABIT_TEMPLATES: HabitInputShape[] = [
  { name: "Tomar agua", emoji: "💧", color: "#0ea5e9", unit: "ml", target: 3000, steps: [250, 500], goal: "at_least", days: ALL, time_of_day: "any" },
  { name: "Caminar", emoji: "🚶", color: "#22c55e", unit: "pasos", target: 8000, steps: [1000, 2000], goal: "at_least", days: ALL, time_of_day: "any" },
  { name: "Ir al gimnasio", emoji: "🏋️", color: "#f97316", unit: null, target: 1, steps: [1], goal: "at_least", days: [0, 1, 2, 3, 4, 5], time_of_day: "any" },
  { name: "Leer", emoji: "📚", color: "#a855f7", unit: "páginas", target: 20, steps: [5, 10], goal: "at_least", days: ALL, time_of_day: "night" },
  { name: "Dormir", emoji: "😴", color: "#6366f1", unit: "h", target: 8, steps: [0.5, 1], goal: "at_least", days: ALL, time_of_day: "morning" },
  { name: "Meditar", emoji: "🧘", color: "#14b8a6", unit: "min", target: 10, steps: [5, 10], goal: "at_least", days: ALL, time_of_day: "morning" },
  { name: "Tomar creatina", emoji: "💪", color: "#ef4444", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "any" },
  { name: "Vitaminas", emoji: "💊", color: "#eab308", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "morning" },
  { name: "Practicar inglés", emoji: "🇬🇧", color: "#3b82f6", unit: "min", target: 30, steps: [10, 15], goal: "at_least", days: WEEKDAYS, time_of_day: "any" },
  { name: "Programar / estudiar", emoji: "💻", color: "#0f766e", unit: "min", target: 60, steps: [15, 30], goal: "at_least", days: WEEKDAYS, time_of_day: "any" },
  { name: "Comer verduras", emoji: "🥗", color: "#16a34a", unit: "porciones", target: 3, steps: [1], goal: "at_least", days: ALL, time_of_day: "any" },
  { name: "Tender la cama", emoji: "🛏️", color: "#64748b", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "morning" },
  { name: "Redes sociales", emoji: "📵", color: "#e11d48", unit: "min", target: 60, steps: [15, 30], goal: "at_most", days: ALL, time_of_day: "any" },
  { name: "Café", emoji: "☕", color: "#92400e", unit: "tazas", target: 2, steps: [1], goal: "at_most", days: ALL, time_of_day: "any" },
  { name: "Día sin azúcar", emoji: "🍬", color: "#db2777", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "night" },
  { name: "Escribir el diario", emoji: "✍️", color: "#8b5cf6", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "night" },
  { name: "No gastar en antojos", emoji: "💰", color: "#15803d", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "night" },
  { name: "Skincare", emoji: "🧴", color: "#f472b6", unit: null, target: 1, steps: [1], goal: "at_least", days: ALL, time_of_day: "night" },
];

export const HABIT_EMOJIS = [
  "✅", "💧", "🚶", "🏃", "🏋️", "💪", "🧘", "😴", "📚", "✍️", "💻", "🇬🇧", "🥗", "🍎", "💊", "☕",
  "📵", "🚭", "🍬", "🧴", "🛏️", "🧹", "🪥", "🌞", "🙏", "🎸", "🎨", "🐶", "💰", "📞", "🚴", "🏊",
];

export const HABIT_COLORS = ["#0ea5e9", "#22c55e", "#f97316", "#a855f7", "#ef4444", "#eab308", "#6366f1", "#14b8a6", "#e11d48", "#64748b"];

/** Unidades con su paso de meta y botones rápidos sugeridos. */
export const HABIT_UNITS: { unit: string; targetStep: number; defaultTarget: number; suggestions: number[] }[] = [
  { unit: "ml", targetStep: 250, defaultTarget: 2000, suggestions: [100, 250, 330, 500, 750, 1000] },
  { unit: "vasos", targetStep: 1, defaultTarget: 8, suggestions: [1, 2] },
  { unit: "min", targetStep: 5, defaultTarget: 30, suggestions: [5, 10, 15, 30, 60] },
  { unit: "h", targetStep: 0.5, defaultTarget: 1, suggestions: [0.5, 1, 2] },
  { unit: "pasos", targetStep: 500, defaultTarget: 8000, suggestions: [500, 1000, 2000, 5000] },
  { unit: "km", targetStep: 0.5, defaultTarget: 5, suggestions: [0.5, 1, 2, 5] },
  { unit: "páginas", targetStep: 5, defaultTarget: 20, suggestions: [1, 5, 10, 20] },
  { unit: "veces", targetStep: 1, defaultTarget: 3, suggestions: [1, 2] },
  { unit: "porciones", targetStep: 1, defaultTarget: 3, suggestions: [1, 2] },
  { unit: "tazas", targetStep: 1, defaultTarget: 2, suggestions: [1] },
  { unit: "g", targetStep: 5, defaultTarget: 30, suggestions: [5, 10, 25, 50] },
];

export const unitInfo = (unit: string | null) => HABIT_UNITS.find((u) => u.unit === unit);

/** Notas rápidas de un toque. */
export const QUICK_NOTES = ["😊 Fácil", "😓 Me costó", "⏰ Lo hice tarde", "🤒 Enfermo", "✈️ De viaje", "🔥 Récord"];
