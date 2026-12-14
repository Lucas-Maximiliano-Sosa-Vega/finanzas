import type { Tables } from "@/types/database";

import type { FoodItem } from "./foods";

export type MealEntry = Pick<Tables<"meal_entries">, "id" | "day" | "meal" | "name" | "serving" | "servings" | "kcal" | "protein" | "carbs" | "fat">;
export type SavedFood = FoodItem & { id: string };

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Suma de calorías y macros (los valores son por porción). */
export const totalsOf = (entries: Pick<MealEntry, "servings" | "kcal" | "protein" | "carbs" | "fat">[]): Macros =>
  entries.reduce(
    (t, e) => ({
      kcal: t.kcal + e.kcal * e.servings,
      protein: t.protein + e.protein * e.servings,
      carbs: t.carbs + e.carbs * e.servings,
      fat: t.fat + e.fat * e.servings,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
