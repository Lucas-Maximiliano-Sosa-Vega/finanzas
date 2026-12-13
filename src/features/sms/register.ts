import "server-only";

import {
  FALLBACK_CATEGORY,
  normalize,
  suggestCategoryName,
} from "@/features/sms/categorize";
import { todayIn } from "@/lib/finance/dates";
import { createAdminClient } from "@/lib/supabase/admin";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export interface PurchaseInput {
  userId: string;
  amount: number;
  merchant: string;
  /** Cuenta donde se carga: la bancaria (débito) o la tarjeta de crédito. */
  accountType: "checking" | "credit_card";
  /** Etiqueta para los mensajes de error y los registros. */
  source: string;
}

/**
 * Crea el gasto de una compra aprobada (SMS o Apple Pay).
 * Categoría: la última usada con el mismo comercio; si no, palabras clave; si no, "Ocio".
 * Evita duplicados si el atajo se dispara dos veces con la misma compra.
 */
export async function registerPurchase({
  userId,
  amount,
  merchant,
  accountType,
  source,
}: PurchaseInput): Promise<Response> {
  const db = createAdminClient();

  const [{ data: accounts }, { data: categories }, { data: profile }] =
    await Promise.all([
      db
        .from("accounts")
        .select("id, name, type")
        .eq("user_id", userId)
        .eq("is_archived", false),
      db
        .from("categories")
        .select("id, name, kind")
        .eq("user_id", userId)
        .eq("kind", "expense"),
      db.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
    ]);

  const account = accounts?.find((a) => a.type === accountType);
  if (!account) {
    return json(
      {
        ok: false,
        error: `No encontré una cuenta ${accountType === "checking" ? "bancaria" : "de crédito"} activa`,
      },
      422,
    );
  }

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

  const byName = (name: string) =>
    categories?.find((c) => normalize(c.name) === name);
  const categoryId =
    previous?.[0]?.category_id ??
    byName(suggestCategoryName(merchant) ?? FALLBACK_CATEGORY)?.id ??
    categories?.[0]?.id;
  if (!categoryId)
    return json({ ok: false, error: "No hay categorías de gasto" }, 422);

  const occurredOn = todayIn(profile?.timezone ?? "UTC");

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
  if (duplicate && duplicate.length > 0)
    return json({ ok: true, duplicate: true });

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
    console.error(`${source} insert:`, error.message);
    return json({ ok: false, error: "No se pudo guardar" }, 500);
  }

  const category = categories?.find((c) => c.id === categoryId)?.name;
  return json({
    ok: true,
    created: { ...data, account: account.name, category },
  });
}
