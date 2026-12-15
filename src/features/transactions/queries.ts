import "server-only";

import { requireUser } from "@/lib/auth";
import type { ISODate } from "@/lib/finance/dates";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type TransactionRow = Pick<
  Tables<"transactions">,
  "id" | "occurred_on" | "kind" | "amount" | "description" | "account_id" | "category_id" | "plan_id" | "installment_no"
>;

const BASE_COLUMNS = "id, occurred_on, kind, amount, description, account_id, category_id";

export async function listTransactions(from: ISODate, to: ISODate): Promise<TransactionRow[]> {
  await requireUser();
  const supabase = await createClient();
  const query = (columns: string) =>
    supabase
      .from("transactions")
      .select(columns)
      .gte("occurred_on", from)
      .lte("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false });

  let { data, error } = await query(`${BASE_COLUMNS}, plan_id, installment_no`);
  // Sin la migración de cuotas las columnas nuevas no existen: seguimos con las de siempre.
  if (error?.code === "42703") ({ data, error } = await query(BASE_COLUMNS));
  if (error) throw new Error(error.message);

  return (data as unknown as Partial<TransactionRow>[]).map((t) => ({
    plan_id: null,
    installment_no: null,
    ...t,
    amount: Number(t.amount),
  })) as TransactionRow[];
}
