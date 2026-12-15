import "server-only";

import { requireUser } from "@/lib/auth";
import type { ISODate } from "@/lib/finance/dates";
import { createClient } from "@/lib/supabase/server";

export interface PlanSummary {
  id: string;
  description: string;
  account_id: string;
  total: number;
  installments: number;
  paid: number;
  remaining: number;
  remainingAmount: number;
  next: { no: number; amount: number; date: ISODate } | null;
  last: ISODate;
}

/** Compras en cuotas con lo que falta por facturar (cuotas con fecha posterior a hoy). Vacío si falta la migración. */
export async function getInstallmentPlans(today: ISODate): Promise<PlanSummary[]> {
  await requireUser();
  const supabase = await createClient();
  const { data: plans, error } = await supabase
    .from("installment_plans")
    .select("id, description, account_id, total_amount, installments")
    .order("first_on", { ascending: false });
  if (error || plans.length === 0) return [];

  const { data: rows } = await supabase
    .from("transactions")
    .select("plan_id, installment_no, amount, occurred_on")
    .in("plan_id", plans.map((p) => p.id))
    .order("installment_no");

  return plans
    .map((p): PlanSummary => {
      const cuotas = (rows ?? []).filter((r) => r.plan_id === p.id).map((r) => ({ no: r.installment_no ?? 0, amount: Number(r.amount), date: r.occurred_on }));
      const future = cuotas.filter((c) => c.date > today);
      return {
        id: p.id,
        description: p.description,
        account_id: p.account_id,
        total: Number(p.total_amount),
        installments: p.installments,
        paid: cuotas.length - future.length,
        remaining: future.length,
        remainingAmount: future.reduce((s, c) => s + c.amount, 0),
        next: future[0] ?? null,
        last: cuotas.at(-1)?.date ?? today,
      };
    })
    .filter((p) => p.remaining > 0);
}
