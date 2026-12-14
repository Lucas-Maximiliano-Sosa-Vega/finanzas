import { addDays, diffInDays, weekdayMondayFirst, type ISODate } from "@/lib/finance/dates";

/** Lunes = 0 … domingo = 6 (igual que en la base de datos). */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const WEEKDAY_LETTER = ["L", "M", "X", "J", "V", "S", "D"] as const;
export const WEEKDAY_SHORT = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"] as const;
export const WEEKDAY_NAME = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;

/** Presets de días para no tener que tocar uno por uno. */
export const DAY_PRESETS = [
  { label: "Todos", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Lun a vie", days: [0, 1, 2, 3, 4] },
  { label: "Fin de semana", days: [5, 6] },
] as const;

/** Lee `?dia=YYYY-MM-DD`; solo acepta fechas hasta hoy y de los últimos 2 años. */
export function resolveDay(param: string | string[] | undefined, today: ISODate): ISODate {
  if (typeof param !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(param)) return today;
  const diff = diffInDays(param, today);
  return diff >= 0 && diff <= 730 ? param : today;
}

/** "1, 3 y 5" → "lun, mié y vie"; todos → "Todos los días". */
export function describeDays(days: readonly number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return "Todos los días";
  if (sorted.length === 0) return "Sin días fijos";
  if (sorted.join() === "0,1,2,3,4") return "Lunes a viernes";
  if (sorted.join() === "5,6") return "Fines de semana";
  return sorted.map((d) => WEEKDAY_SHORT[d]).join(" · ");
}

export const weekdayOf = weekdayMondayFirst;

/** Días de `from` a `to` inclusive. */
export function daysBetween(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const numberFormat = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
const compactFormat = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

/** 3000 → "3000", 2.5 → "2,5" (sin separador de miles para cantidades pequeñas). */
export const formatQty = (value: number) => numberFormat.format(value);
export const formatOne = (value: number) => compactFormat.format(value);

const SINGULAR: Record<string, string> = {
  tazas: "taza",
  páginas: "página",
  porciones: "porción",
  vasos: "vaso",
  veces: "vez",
  pasos: "paso",
};

/** "3000 ml" → "3 L", "1 tazas" → "1 taza"; resto igual. */
export function formatAmount(value: number, unit: string | null): string {
  if (!unit) return formatQty(value);
  if (unit === "ml" && value >= 1000) return `${formatQty(value / 1000)} L`;
  return `${formatQty(value)} ${value === 1 ? (SINGULAR[unit] ?? unit) : unit}`;
}

/** Texto negro o blanco según qué se lee mejor sobre ese color (#rrggbb). */
export function readableOn(hex: string): "#000000" | "#ffffff" {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return luminance > 0.4 ? "#000000" : "#ffffff";
}
