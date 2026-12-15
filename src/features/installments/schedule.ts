import { addMonths, type ISODate } from "@/lib/finance/dates";

export interface Installment {
  no: number;
  amount: number;
  date: ISODate;
}

/**
 * Reparte el total en `count` cuotas mensuales a partir de `firstOn` (la primera es la fecha de la compra).
 * La cuota se redondea como el banco (a unidades enteras si el total es entero); la última absorbe la diferencia.
 */
export function buildSchedule(total: number, count: number, firstOn: ISODate): Installment[] {
  const exact = total / count;
  const base = Number.isInteger(total) ? Math.round(exact) : Math.round(exact * 100) / 100;
  return Array.from({ length: count }, (_, i) => ({
    no: i + 1,
    amount: i === count - 1 ? Math.round((total - base * (count - 1)) * 100) / 100 : base,
    date: addMonths(firstOn, i),
  }));
}

export const INSTALLMENT_CHOICES = [3, 6, 12, 18, 24] as const;
