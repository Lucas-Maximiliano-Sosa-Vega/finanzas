import type { NextRequest } from "next/server";

import { getApiAccess, isAuthorized } from "@/features/mcp/auth";
import { parseAmount, titleCase } from "@/features/sms/parse";
import { registerPurchase } from "@/features/sms/register";

/**
 * Registra un pago hecho con Apple Pay (automatización "Transacción" de Atajos en iPhone).
 *
 *   POST /api/wallet?key=<MCP_SECRET>&cuenta=debito|credito     (o  Authorization: Bearer <MCP_SECRET>)
 *   cuerpo JSON: {"amount": "43000", "merchant": "JUAN VALDEZ"}   (también acepta "name" y formulario)
 *
 * Cuenta: por defecto la bancaria (débito). Con ?cuenta=credito, la tarjeta de crédito.
 * Categoría y duplicados: igual que /api/sms.
 */

export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function readFields(
  request: NextRequest,
): Promise<Record<string, string>> {
  const raw = await request.text();
  const type = request.headers.get("content-type") ?? "";
  const out: Record<string, string> = {};

  const take = (source: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(source)) {
      if (typeof value === "string" || typeof value === "number")
        out[key.toLowerCase()] = String(value);
    }
  };

  if (type.includes("application/x-www-form-urlencoded")) {
    take(Object.fromEntries(new URLSearchParams(raw)));
  } else {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object")
        take(parsed as Record<string, unknown>);
    } catch {
      // Cuerpo vacío o que no es JSON: se usan solo los parámetros de la URL.
    }
  }
  for (const [key, value] of request.nextUrl.searchParams) {
    if (key !== "key" && key !== "cuenta") out[key.toLowerCase()] ??= value;
  }
  return out;
}

export async function POST(request: NextRequest) {
  const access = getApiAccess();
  if (!access) return new Response("No configurado", { status: 503 });
  if (!isAuthorized(request, access.secret))
    return new Response("No autorizado", { status: 401 });

  const fields = await readFields(request);
  const amount = parseAmount(fields.amount ?? "");
  if (!amount) return json({ ok: false, error: "Falta un monto válido" }, 422);

  const merchant = titleCase(
    (fields.merchant || fields.name || "Apple Pay").trim(),
  ).slice(0, 200);
  const credit = /^cr[eé]dito$/i.test(
    request.nextUrl.searchParams.get("cuenta") ?? "",
  );

  return registerPurchase({
    userId: access.userId,
    amount,
    merchant,
    accountType: credit ? "credit_card" : "checking",
    source: "wallet",
  });
}

export function GET() {
  return new Response("Método no permitido", {
    status: 405,
    headers: { Allow: "POST" },
  });
}
