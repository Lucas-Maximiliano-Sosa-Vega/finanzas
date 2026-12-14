export const MEALS = [
  { value: "desayuno", label: "Desayuno", emoji: "☕" },
  { value: "almuerzo", label: "Almuerzo", emoji: "🍽️" },
  { value: "merienda", label: "Merienda", emoji: "🥪" },
  { value: "cena", label: "Cena", emoji: "🌙" },
  { value: "snack", label: "Snacks", emoji: "🍎" },
] as const;

export type Meal = (typeof MEALS)[number]["value"];
export const MEAL_VALUES = MEALS.map((m) => m.value) as [Meal, ...Meal[]];

/** Comida sugerida según la hora. */
export function mealForHour(hour: number): Meal {
  if (hour < 11) return "desayuno";
  if (hour < 15) return "almuerzo";
  if (hour < 19) return "merienda";
  if (hour < 23) return "cena";
  return "snack";
}

export interface FoodItem {
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  category?: string;
}

export const FOOD_CATEGORIES = [
  { value: "proteinas", label: "Proteínas", emoji: "🍗" },
  { value: "carbos", label: "Carbohidratos", emoji: "🍚" },
  { value: "frutas", label: "Frutas y verduras", emoji: "🥦" },
  { value: "lacteos", label: "Lácteos y huevos", emoji: "🥛" },
  { value: "py", label: "Típicos de Paraguay", emoji: "🇵🇾" },
  { value: "snacks", label: "Snacks y extras", emoji: "🥜" },
  { value: "rapida", label: "Comida rápida", emoji: "🍔" },
  { value: "bebidas", label: "Bebidas", emoji: "🥤" },
] as const;

const f = (category: string, name: string, serving: string, kcal: number, protein: number, carbs: number, fat: number): FoodItem => ({
  category,
  name,
  serving,
  kcal,
  protein,
  carbs,
  fat,
});

/** Valores aproximados por porción (referencias generales; cada producto varía). */
export const FOOD_LIBRARY: FoodItem[] = [
  f("proteinas", "Pechuga de pollo", "100 g cocida", 165, 31, 0, 3.6),
  f("proteinas", "Muslo de pollo sin piel", "100 g cocido", 210, 26, 0, 11),
  f("proteinas", "Carne vacuna magra", "100 g cocida", 215, 26, 0, 12),
  f("proteinas", "Carne molida", "100 g cocida", 250, 26, 0, 15),
  f("proteinas", "Cerdo (lomo)", "100 g cocido", 200, 27, 0, 9),
  f("proteinas", "Atún al agua", "1 lata (120 g)", 130, 29, 0, 1),
  f("proteinas", "Salmón", "100 g cocido", 208, 20, 0, 13),
  f("proteinas", "Tilapia / surubí", "100 g cocido", 130, 26, 0, 2.7),
  f("proteinas", "Whey protein", "1 scoop (30 g)", 120, 24, 3, 1.5),
  f("proteinas", "Barra de proteína", "1 unidad", 200, 20, 20, 7),
  f("proteinas", "Jamón cocido", "2 fetas (40 g)", 45, 7, 1, 1.5),
  f("lacteos", "Huevo entero", "1 unidad", 72, 6.3, 0.4, 4.8),
  f("lacteos", "Clara de huevo", "1 unidad", 17, 3.6, 0.2, 0.1),
  f("lacteos", "Leche entera", "1 vaso (250 ml)", 150, 8, 12, 8),
  f("lacteos", "Leche descremada", "1 vaso (250 ml)", 85, 8.5, 12, 0.2),
  f("lacteos", "Yogur griego natural", "1 pote (170 g)", 100, 17, 6, 0.7),
  f("lacteos", "Yogur bebible", "1 vaso (200 ml)", 150, 6, 24, 3),
  f("lacteos", "Queso Paraguay", "30 g", 90, 6, 1, 7),
  f("lacteos", "Queso muzzarella", "30 g", 85, 6, 1, 6),
  f("carbos", "Arroz blanco", "1 taza cocido (160 g)", 205, 4.3, 45, 0.4),
  f("carbos", "Arroz integral", "1 taza cocido (195 g)", 215, 5, 45, 1.8),
  f("carbos", "Fideos", "1 taza cocidos (140 g)", 220, 8, 43, 1.3),
  f("carbos", "Avena", "40 g", 150, 5, 27, 2.6),
  f("carbos", "Pan blanco", "1 rebanada (25 g)", 67, 2, 12.5, 0.8),
  f("carbos", "Pan integral", "1 rebanada (30 g)", 75, 3.6, 13, 1),
  f("carbos", "Papa hervida", "100 g", 87, 1.9, 20, 0.1),
  f("carbos", "Batata asada", "100 g", 90, 2, 21, 0.2),
  f("carbos", "Porotos cocidos", "1/2 taza (90 g)", 115, 7.6, 20, 0.5),
  f("carbos", "Lentejas cocidas", "1/2 taza (100 g)", 116, 9, 20, 0.4),
  f("carbos", "Granola", "40 g", 180, 4, 26, 7),
  f("carbos", "Galletitas de agua", "5 unidades (30 g)", 130, 3, 21, 4),
  f("py", "Mandioca hervida", "100 g", 125, 1, 30, 0.3),
  f("py", "Chipa", "1 unidad (50 g)", 180, 5, 18, 10),
  f("py", "Sopa paraguaya", "1 porción (100 g)", 250, 8, 20, 15),
  f("py", "Empanada de carne", "1 unidad", 290, 11, 28, 15),
  f("py", "Milanesa de carne", "1 unidad (150 g)", 380, 30, 18, 20),
  f("py", "Mbejú", "1 porción (100 g)", 330, 9, 45, 13),
  f("py", "Vori vori", "1 plato", 350, 18, 40, 13),
  f("py", "Asado (vacío)", "150 g", 450, 36, 0, 34),
  f("py", "Chipa guasu", "1 porción (100 g)", 230, 8, 22, 12),
  f("frutas", "Banana", "1 mediana", 105, 1.3, 27, 0.4),
  f("frutas", "Manzana", "1 mediana", 95, 0.5, 25, 0.3),
  f("frutas", "Naranja", "1 unidad", 62, 1.2, 15, 0.2),
  f("frutas", "Mango", "1 taza (165 g)", 100, 1.4, 25, 0.6),
  f("frutas", "Frutillas", "1 taza (150 g)", 48, 1, 11, 0.5),
  f("frutas", "Palta", "1/2 unidad (100 g)", 160, 2, 9, 15),
  f("frutas", "Brócoli", "1 taza (90 g)", 31, 2.5, 6, 0.3),
  f("frutas", "Ensalada mixta", "1 plato", 50, 2, 9, 0.5),
  f("frutas", "Tomate", "1 unidad", 22, 1, 5, 0.2),
  f("snacks", "Mantequilla de maní", "1 cucharada (16 g)", 95, 3.5, 3.5, 8),
  f("snacks", "Maní", "30 g", 170, 7, 5, 14),
  f("snacks", "Almendras", "30 g", 175, 6, 6, 15),
  f("snacks", "Aceite de oliva", "1 cucharada", 120, 0, 0, 14),
  f("snacks", "Chocolate", "30 g", 160, 2, 17, 9),
  f("snacks", "Miel", "1 cucharada", 64, 0, 17, 0),
  f("rapida", "Hamburguesa simple", "1 unidad", 300, 15, 33, 12),
  f("rapida", "Hamburguesa doble con queso", "1 unidad", 450, 25, 35, 23),
  f("rapida", "Papas fritas medianas", "1 porción", 365, 4, 48, 17),
  f("rapida", "Pizza", "1 porción", 285, 12, 36, 10),
  f("rapida", "Lomito árabe", "1 unidad", 650, 35, 60, 28),
  f("rapida", "Pancho / hot dog", "1 unidad", 290, 10, 24, 17),
  f("bebidas", "Gaseosa común", "500 ml", 210, 0, 53, 0),
  f("bebidas", "Gaseosa zero", "500 ml", 2, 0, 0, 0),
  f("bebidas", "Cerveza", "1 lata (355 ml)", 150, 1.6, 13, 0),
  f("bebidas", "Jugo de naranja", "1 vaso (250 ml)", 110, 2, 26, 0.5),
  f("bebidas", "Café con leche", "1 taza", 70, 4, 6, 3),
  f("bebidas", "Bebida isotónica", "500 ml", 130, 0, 32, 0),
  f("bebidas", "Tereré / agua", "Libre", 0, 0, 0, 0),
];

export type Objective = "cut" | "maintain" | "bulk";
export type Activity = "low" | "medium" | "high";

export const OBJECTIVES: { value: Objective; label: string; emoji: string }[] = [
  { value: "cut", label: "Definir", emoji: "🔥" },
  { value: "maintain", label: "Mantener", emoji: "⚖️" },
  { value: "bulk", label: "Volumen", emoji: "💪" },
];

export const ACTIVITIES: { value: Activity; label: string; hint: string }[] = [
  { value: "low", label: "Baja", hint: "Oficina, 1–2 entrenos" },
  { value: "medium", label: "Media", hint: "3–4 entrenos" },
  { value: "high", label: "Alta", hint: "5+ entrenos o trabajo físico" },
];

/**
 * Estimación orientativa (no reemplaza a un nutricionista):
 * mantenimiento ≈ peso × 29/33/37 kcal según actividad; definir −15 %, volumen +10 %.
 * Proteína 2,2 / 2,0 / 1,8 g por kg, grasa 0,9 g por kg y el resto en carbohidratos.
 */
export function suggestGoals(weight: number, objective: Objective, activity: Activity) {
  const factor = { low: 29, medium: 33, high: 37 }[activity];
  const adjust = { cut: 0.85, maintain: 1, bulk: 1.1 }[objective];
  const kcal = Math.max(1200, Math.round((weight * factor * adjust) / 50) * 50);
  const protein = Math.round(weight * { cut: 2.2, maintain: 2, bulk: 1.8 }[objective]);
  const fat = Math.round(weight * 0.9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein_g: protein, carbs_g: carbs, fat_g: fat };
}

export const DEFAULT_GOALS = { kcal: 2200, protein_g: 150, carbs_g: 250, fat_g: 70 };
