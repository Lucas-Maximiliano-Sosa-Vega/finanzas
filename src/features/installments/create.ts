import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { buildSchedule } from "./schedule";

export interface PlanInput {
  account_id: string;
  category_id: string;
  description: string;
  total: number;
  installments: number;
  /** Fecha de la compra = fecha de la primera cuota. */
  first_on: string;
  /** Cuotas sueltas ya cargadas a mano que este plan reemplaza (se borran al crearlo). */
  replace_transaction_ids?: string[];
}

export type PlanResult =
  | { ok: true; plan_id: string; cuota: number; cuotas: number; total: number; primera: string; ultima: string }
  | { ok: false; error: string };

const MISSING = "Falta aplicar la migración de compras en cuotas en Supabase.";

/**
 * Crea la compra en cuotas: un plan + un movimiento por cuota (fechas mensuales).
 * `userId` va explícito porque el cliente de servicio (MCP) no tiene auth.uid().
 * Los triggers de la base validan que cuenta y categoría sean de ese usuario.
 */
export async function createInstallmentPlan(
  db: SupabaseClient<Database>,
  userId: string,
  input: PlanInput,
): Promise<PlanResult> {
  const { data: account, error: accountError } = await db
    .from("accounts")
    .select("type")
    .eq("id", input.account_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (accountError) return { ok: false, error: "No se pudo leer la cuenta." };
  if (!account) return { ok: false, error: "Cuenta inválida." };
  if (account.type !== "credit_card") return { ok: false, error: "Las compras en cuotas se cargan en una tarjeta de crédito." };

  const schedule = buildSchedule(input.total, input.installments, input.first_on);

  const { data: plan, error } = await db
    .from("installment_plans")
    .insert({
      user_id: userId,
      account_id: input.account_id,
      category_id: input.category_id,
      description: input.description,
      total_amount: input.total,
      installments: input.installments,
      first_on: input.first_on,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { ok: false, error: MISSING };
    return { ok: false, error: error.code === "P0001" ? error.message : "No se pudo guardar la compra en cuotas." };
  }

  const { error: rowsError } = await db.from("transactions").insert(
    schedule.map((c) => ({
      user_id: userId,
      account_id: input.account_id,
      category_id: input.category_id,
      amount: c.amount,
      occurred_on: c.date,
      description: `${input.description} (cuota ${c.no}/${input.installments})`,
      plan_id: plan.id,
      installment_no: c.no,
    })),
  );
  if (rowsError) {
    await db.from("installment_plans").delete().eq("id", plan.id).eq("user_id", userId);
    return { ok: false, error: rowsError.code === "P0001" ? rowsError.message : "No se pudieron guardar las cuotas." };
  }

  if (input.replace_transaction_ids?.length) {
    await db.from("transactions").delete().eq("user_id", userId).in("id", input.replace_transaction_ids).is("plan_id", null);
  }

  return {
    ok: true,
    plan_id: plan.id,
    cuota: schedule[0]!.amount,
    cuotas: input.installments,
    total: input.total,
    primera: schedule[0]!.date,
    ultima: schedule.at(-1)!.date,
  };
}
