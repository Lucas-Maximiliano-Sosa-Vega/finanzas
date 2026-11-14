import type { NextRequest } from "next/server";

import { getApiAccess, isAuthorized } from "@/features/mcp/auth";
import { FALLBACK_CATEGORY, normalize, suggestCategoryName } from "@/features/sms/categorize";
import { parsePurchaseSms } from "@/features/sms/parse";
import { todayIn } from "@/lib/finance/dates";
import { createAdminClient } from "@/lib/supabase/admin";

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
    return params.get("text") ?? params.get("message") ?? params.get("body") ?? raw;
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

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const access = getApiAccess();
  if (!access) return new Response("No configurado", { status: 503 });
  if (!isAuthorized(request, access.secret)) return new Response("No autorizado", { status: 401 });
  const { userId } = access;

  const parsed = parsePurchaseSms((await readText(request)).slice(0, 2000));
  if (parsed.status === "ignored") return json({ ok: true, ignored: parsed.reason });
  if (parsed.status === "unrecognized") return json({ ok: false, error: "No reconocí el formato del SMS" }, 422);
  const { amount, merchant, isDebit } = parsed.purchase;

  const db = createAdminClient();

  const [{ data: accounts }, { data: categories }, { data: profile }] = await Promise.all([
    db.from("accounts").select("id, name, type").eq("user_id", userId).eq("is_archived", false),
    db.from("categories").select("id, name, kind").eq("user_id", userId).eq("kind", "expense"),
    db.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);

  const account = accounts?.find((a) => a.type === (isDebit ? "checking" : "credit_card"));
  if (!account) return json({ ok: false, error: `No encontré una cuenta ${isDebit ? "bancaria" : "de crédito"} activa` }, 422);

  // 1) Misma categoría que la última vez en este comercio (aprende de tus correcciones).
  const escaped = merchant.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: previous } = await db
    .from("transactions")
    .select("category_id")
    .eq("user_id", userId)
    .eq("kind", "expense")
    .ilike("description", escaped)
    .order("created_at", { ascending: false })
    .limit(1);

  const byName = (name: string) => categories?.find((c) => normalize(c.name) === name);
  const categoryId =
    previous?.[0]?.category_id ??
    byName(suggestCategoryName(merchant) ?? FALLBACK_CATEGORY)?.id ??
    categories?.[0]?.id;
  if (!categoryId) return json({ ok: false, error: "No hay categorías de gasto" }, 422);

  const occurredOn = todayIn(profile?.timezone ?? "UTC");

  // Evita duplicados si el atajo se dispara dos veces con el mismo SMS.
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: duplicate } = await db
    .from("transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("account_id", account.id)
    .eq("amount", amount)
    .eq("occurred_on", occurredOn)
    .ilike("description", escaped)
    .gte("created_at", since)
    .limit(1);
  if (duplicate && duplicate.length > 0) return json({ ok: true, duplicate: true });

  const { data, error } = await db
    .from("transactions")
    .insert({
      user_id: userId,
      account_id: account.id,
      category_id: categoryId,
      amount,
      occurred_on: occurredOn,
      description: merchant,
    })
    .select("id, amount, occurred_on, description")
    .single();
  if (error) {
    console.error("sms insert:", error.message);
    return json({ ok: false, error: "No se pudo guardar" }, 500);
  }

  const category = categories?.find((c) => c.id === categoryId)?.name;
  return json({ ok: true, created: { ...data, account: account.name, category } });
}

export function GET() {
  return new Response("Método no permitido", { status: 405, headers: { Allow: "POST" } });
}
