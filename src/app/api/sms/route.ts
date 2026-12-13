import type { NextRequest } from "next/server";

import { getApiAccess, isAuthorized } from "@/features/mcp/auth";
import { parsePurchaseSms } from "@/features/sms/parse";
import { registerPurchase } from "@/features/sms/register";

/**
 * Registra una compra a partir del SMS del banco (pensado para un atajo de iOS / automatización de Android).
 *
 *   POST /api/sms?key=<MCP_SECRET>        (o  Authorization: Bearer <MCP_SECRET>)
 *   cuerpo: el texto del SMS (text/plain), o JSON {"text": "..."}, o formulario text=...
 *
 * Cuenta: tarjeta de crédito, salvo que el SMS diga "débito" (entonces la cuenta bancaria).
 * Categoría: la última usada con el mismo comercio; si no, palabras clave; si no, "Ocio".
 */

export const dynamic = "force-dynamic";

async function readText(request: NextRequest): Promise<string> {
  const raw = await request.text();
  const type = request.headers.get("content-type") ?? "";

  if (type.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(raw);
    return (
      params.get("text") ?? params.get("message") ?? params.get("body") ?? raw
    );
  }
  try {
    const json: unknown = JSON.parse(raw);
    if (typeof json === "string") return json;
    if (json && typeof json === "object") {
      const record = json as Record<string, unknown>;
      for (const key of ["text", "message", "body", "sms"]) {
        if (typeof record[key] === "string") return record[key];
      }
    }
  } catch {
    // No era JSON: es el texto del SMS tal cual.
  }
  return raw;
}

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const access = getApiAccess();
  if (!access) return new Response("No configurado", { status: 503 });
  if (!isAuthorized(request, access.secret))
    return new Response("No autorizado", { status: 401 });
  const { userId } = access;

  const parsed = parsePurchaseSms((await readText(request)).slice(0, 2000));
  if (parsed.status === "ignored")
    return json({ ok: true, ignored: parsed.reason });
  if (parsed.status === "unrecognized")
    return json({ ok: false, error: "No reconocí el formato del SMS" }, 422);
  const { amount, merchant, isDebit } = parsed.purchase;

  return registerPurchase({
    userId,
    amount,
    merchant,
    accountType: isDebit ? "checking" : "credit_card",
    source: "sms",
  });
}

export function GET() {
  return new Response("Método no permitido", {
    status: 405,
    headers: { Allow: "POST" },
  });
}
