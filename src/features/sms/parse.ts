/** Compra aprobada leída de un SMS del banco. */
export interface ParsedPurchase {
  amount: number;
  merchant: string;
  /** El SMS dice que es tarjeta de débito (si no, se asume crédito). */
  isDebit: boolean;
}

export type ParseResult =
  | { status: "purchase"; purchase: ParsedPurchase }
  /** SMS reconocido pero que no hay que registrar (rechazada, reversa, informativo…). */
  | { status: "ignored"; reason: string }
  | { status: "unrecognized" };

/** "86.000-" → 86000 · "1.250,50" → 1250.5 */
export function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;
  const decimal = /,(\d{1,2})$/.exec(cleaned);
  const normalized = decimal
    ? `${cleaned.slice(0, decimal.index).replace(/[.,]/g, "")}.${decimal[1]}`
    : cleaned.replace(/[.,]/g, "");
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

export function titleCase(text: string) {
  return text
    .toLowerCase()
    .replace(/(^|[\s\-/&.'])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toUpperCase());
}

/**
 * Interpreta SMS tipo (Banco Continental):
 *   "… informa. TRANS. APROBADA de la tarjeta VISA CLASICA, monto: 86.000-, en: VERDAD CONSECUENCIA ASUPY."
 */
export function parsePurchaseSms(text: string): ParseResult {
  const body = text.replace(/\s+/g, " ").trim();
  if (!body) return { status: "unrecognized" };

  const upper = body.toUpperCase();
  if (/RECHAZAD|DENEGAD|REVERS|ANULAD|DEVOLUC/.test(upper)) return { status: "ignored", reason: "no es una compra aprobada" };
  if (!upper.includes("APROBADA")) return { status: "unrecognized" };

  const amountMatch = /MONTO:?\s*([\d.,]+)/i.exec(body);
  const merchantMatch = /\bEN:\s*(.+?)[\s.\-]*$/i.exec(body);
  const amount = amountMatch ? parseAmount(amountMatch[1]) : null;
  const merchant = merchantMatch?.[1].trim();
  if (!amount || !merchant) return { status: "unrecognized" };

  return {
    status: "purchase",
    purchase: { amount, merchant: titleCase(merchant).slice(0, 200), isDebit: /D[EÉ]BITO/i.test(body) },
  };
}
