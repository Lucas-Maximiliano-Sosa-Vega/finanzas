"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  failure,
  formDataToObject,
  fromDbError,
  fromZodError,
  isoDate,
  money,
  success,
  uuid,
  type ActionState,
} from "@/lib/actions";
import { createInstallmentPlan } from "@/features/installments/create";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const transactionSchema = z.object({
  id: uuid.optional(),
  amount: money,
  category_id: z.uuid({ error: "Elige una categoría" }),
  account_id: z.uuid({ error: "Elige una cuenta" }),
  occurred_on: isoDate,
  description: z.string().max(200, { error: "Máximo 200 caracteres" }).optional(),
  /** Solo en gastos nuevos con tarjeta de crédito: reparte el importe (total) en esta cantidad de cuotas. */
  installments: z.coerce.number().int().min(2, { error: "Mínimo 2 cuotas" }).max(60, { error: "Máximo 60 cuotas" }).optional(),
});

/** Crea o, si viene `id`, actualiza un movimiento. `kind` lo fija un trigger según la categoría. */
export async function saveTransaction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const claims = await requireUser();
  const raw = formDataToObject(formData);
  if (!raw.installments) delete raw.installments;
  const parsed = transactionSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);

  const { id, description, installments, ...values } = parsed.data;
  const supabase = await createClient();

  if (installments && !id) {
    const result = await createInstallmentPlan(supabase, claims.sub, {
      account_id: values.account_id,
      category_id: values.category_id,
      description: description?.trim() || "Compra en cuotas",
      total: values.amount,
      installments,
      first_on: values.occurred_on,
    });
    if (!result.ok) return failure(result.error);
    refresh();
    return success(`Compra en ${installments} cuotas registrada`);
  }

  const row = { ...values, description: description ?? null };

  const { error } = id
    ? await supabase.from("transactions").update(row).eq("id", id)
    : await supabase.from("transactions").insert(row);

  if (error) return fromDbError(error);

  refresh();
  return success(id ? "Movimiento actualizado" : "Movimiento registrado");
}

export async function deleteTransaction(id: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(id).success) return failure("Movimiento inválido");

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return fromDbError(error);

  refresh();
  return success("Movimiento eliminado");
}

/** Borra una compra en cuotas completa (el plan y todas sus cuotas). */
export async function deleteInstallmentPlan(planId: string): Promise<ActionState> {
  await requireUser();
  if (!uuid.safeParse(planId).success) return failure("Compra inválida");

  const supabase = await createClient();
  const { error } = await supabase.from("installment_plans").delete().eq("id", planId);
  if (error) return fromDbError(error);

  refresh();
  return success("Compra en cuotas eliminada");
}
