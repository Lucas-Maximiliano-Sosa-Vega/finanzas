import "server-only";

import { z } from "zod";

import { ACCOUNT_TYPE_VALUES } from "@/features/accounts/labels";
import { createInstallmentPlan } from "@/features/installments/create";
import { libraryMuscle } from "@/features/training/library";
import { todayIn } from "@/lib/finance/dates";
import { getPayCycle } from "@/lib/finance/pay-cycle";
import { BUCKETS, evaluateBucket, type CycleTotals, type RuleTargets } from "@/lib/finance/rule";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TablesUpdate } from "@/types/database";

/** Resultado de una herramienta MCP. */
export interface ToolResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

const ok = (data: unknown): ToolResult => ({
  content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
});
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

type Db = ReturnType<typeof createAdminClient>;
interface Ctx {
  db: Db;
  userId: string;
}

/** Mensaje útil: los `raise exception` de los triggers (P0001) ya vienen en español. */
function dbFail(error: { code?: string; message: string }, fallback: string): ToolResult {
  switch (error.code) {
    case "P0001":
      return fail(error.message);
    case "23505":
      return fail("Ya existe un registro con esos datos.");
    case "23503":
      return fail("Está en uso por otros registros.");
    case "23514":
      return fail("Algún valor no es válido.");
    default:
      return fail(fallback);
  }
}

/* -------------------------------------------------------------------------- */
/* Esquemas                                                                   */
/* -------------------------------------------------------------------------- */

const uuid = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD");
const amount = z.number().positive().max(999_999_999_999);
const round2 = (n: number) => Math.round(n * 100) / 100;

const bucketEnum = z.enum(BUCKETS);

/* -------------------------------------------------------------------------- */
/* Utilidades de lectura                                                      */
/* -------------------------------------------------------------------------- */

async function getProfile({ db, userId }: Ctx) {
  const { data } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  return data;
}

/** Lee todas las filas paginando (PostgREST limita a 1000 por consulta). */
async function fetchAllTransactions({ db, userId }: Ctx, from?: string, to?: string) {
  const rows: { account_id: string; category_id: string; kind: "income" | "expense"; amount: number }[] = [];
  for (let start = 0; ; start += 1000) {
    let query = db
      .from("transactions")
      .select("account_id, category_id, kind, amount")
      .eq("user_id", userId)
      .order("created_at")
      .range(start, start + 999);
    if (from) query = query.gte("occurred_on", from);
    if (to) query = query.lte("occurred_on", to);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/* -------------------------------------------------------------------------- */
/* Herramientas                                                               */
/* -------------------------------------------------------------------------- */

interface Tool<S extends z.ZodType> {
  name: string;
  description: string;
  schema: S;
  /** Solo lectura / destructiva / idempotente: ayuda a Claude a pedir confirmación. */
  hints: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
  run: (args: z.output<S>, ctx: Ctx) => Promise<ToolResult>;
}

const tool = <S extends z.ZodType>(t: Tool<S>) => t;
const noArgs = z.object({}).strict();

const movementFields = {
  amount: amount.describe("Importe positivo, p. ej. 45.90"),
  category_id: uuid.describe("UUID de listar_categorias"),
  account_id: uuid.describe("UUID de listar_cuentas"),
  occurred_on: isoDate.describe("Fecha AAAA-MM-DD"),
  description: z.string().trim().max(200).describe("Comercio o detalle, máx. 200 caracteres"),
};

const allTools = [
  /* --- Lectura ------------------------------------------------------------ */
  tool({
    name: "listar_cuentas",
    description:
      "Lista las cuentas con su tipo, saldo inicial, saldo actual y si están archivadas. " +
      "Las tarjetas de crédito con límite incluyen credit_limit y available (lo que queda por gastar).",
    schema: z.object({ incluir_archivadas: z.boolean().optional() }),
    hints: { readOnlyHint: true },
    async run({ incluir_archivadas }, ctx) {
      const read = async (withLimit: boolean) => {
        let query = ctx.db
          .from("accounts")
          .select(
            withLimit
              ? "id, name, type, initial_balance, is_archived, credit_limit"
              : "id, name, type, initial_balance, is_archived",
          )
          .eq("user_id", ctx.userId)
          .order("name");
        if (!incluir_archivadas) query = query.eq("is_archived", false);
        return query;
      };
      // Si aún no se aplicó la migración de límites, lee sin esa columna.
      let result = await read(true);
      if (result.error) result = await read(false);
      if (result.error) return fail("No se pudieron leer las cuentas.");
      const accounts = result.data as unknown as {
        id: string;
        name: string;
        type: string;
        initial_balance: number;
        is_archived: boolean;
        credit_limit?: number | null;
      }[];

      const delta = new Map<string, number>();
      for (const t of await fetchAllTransactions(ctx)) {
        delta.set(t.account_id, (delta.get(t.account_id) ?? 0) + (t.kind === "income" ? t.amount : -t.amount));
      }
      // Las transferencias mueven saldo entre cuentas (si aún no existe la tabla, se ignoran).
      const { data: transfers } = await ctx.db
        .from("transfers")
        .select("from_account_id, to_account_id, amount")
        .eq("user_id", ctx.userId);
      for (const t of transfers ?? []) {
        delta.set(t.from_account_id, (delta.get(t.from_account_id) ?? 0) - Number(t.amount));
        delta.set(t.to_account_id, (delta.get(t.to_account_id) ?? 0) + Number(t.amount));
      }
      return ok(
        accounts.map((a) => {
          const balance = round2(a.initial_balance + (delta.get(a.id) ?? 0));
          return {
            id: a.id,
            name: a.name,
            type: a.type,
            archived: a.is_archived,
            initial_balance: a.initial_balance,
            balance,
            // Tarjetas con límite: el saldo es la deuda (negativo); disponible = límite + saldo.
            ...(a.credit_limit != null && { credit_limit: a.credit_limit, available: round2(a.credit_limit + balance) }),
          };
        }),
      );
    },
  }),

  tool({
    name: "listar_categorias",
    description:
      "Lista categorías y subcategorías (id, nombre, tipo income/expense, bloque 50/30/20, tope target_pct, parent_id). " +
      "Úsalo antes de crear un movimiento para elegir category_id.",
    schema: noArgs,
    hints: { readOnlyHint: true },
    async run(_args, { db, userId }) {
      const { data, error } = await db
        .from("categories")
        .select("id, name, kind, bucket, target_pct, parent_id")
        .eq("user_id", userId)
        .order("kind")
        .order("name");
      return error ? fail("No se pudieron leer las categorías.") : ok(data);
    },
  }),

  tool({
    name: "listar_movimientos_recientes",
    description: "Últimos movimientos (con id, para poder editarlos o borrarlos). Sirve también para revisar duplicados.",
    schema: z.object({
      limit: z.number().int().min(1).max(50).optional().describe("Por defecto 10"),
      desde: isoDate.optional().describe("Solo movimientos desde esta fecha"),
      hasta: isoDate.optional().describe("Solo movimientos hasta esta fecha (por defecto hoy: las cuotas futuras no se listan)"),
      category_id: uuid.optional(),
      account_id: uuid.optional(),
    }),
    hints: { readOnlyHint: true },
    async run({ limit, desde, hasta: hastaInput, category_id, account_id }, { db, userId }) {
      const hasta =
        hastaInput ?? todayIn((await db.from("profiles").select("timezone").eq("id", userId).maybeSingle()).data?.timezone ?? "UTC");
      let query = db
        .from("transactions")
        .select("id, kind, amount, occurred_on, description, account_id, category_id")
        .eq("user_id", userId)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit ?? 10);
      if (desde) query = query.gte("occurred_on", desde);
      if (hasta) query = query.lte("occurred_on", hasta);
      if (category_id) query = query.eq("category_id", category_id);
      if (account_id) query = query.eq("account_id", account_id);
      const { data, error } = await query;
      return error ? fail("No se pudieron leer los movimientos.") : ok(data);
    },
  }),

  tool({
    name: "resumen_ciclo",
    description:
      "Resumen del ciclo de cobro (el 'mes' financiero): ingresos, gasto por bloque 50/30/20 frente a su límite, " +
      "estado (ok/warning/exceeded/achieved) y gasto por categoría. Sin fecha usa el ciclo actual.",
    schema: z.object({ fecha: isoDate.optional().describe("Cualquier fecha dentro del ciclo que se quiere ver") }),
    hints: { readOnlyHint: true },
    async run({ fecha }, ctx) {
      const profile = await getProfile(ctx);
      if (!profile) return fail("No se encontró el perfil del usuario.");

      const today = todayIn(profile.timezone);
      const cycle = getPayCycle(fecha ?? today, profile.payday);

      const [rows, { data: categories }] = await Promise.all([
        fetchAllTransactions(ctx, cycle.start, cycle.end),
        ctx.db.from("categories").select("id, name, bucket, parent_id").eq("user_id", ctx.userId),
      ]);
      const byId = new Map((categories ?? []).map((c) => [c.id, c]));

      const totals: CycleTotals = { income: 0, needs: 0, wants: 0, savings: 0 };
      const perCategory = new Map<string, number>();
      for (const t of rows) {
        if (t.kind === "income") {
          totals.income += t.amount;
          continue;
        }
        const category = byId.get(t.category_id);
        if (category?.bucket) totals[category.bucket] += t.amount;
        const parent = category?.parent_id ? byId.get(category.parent_id) : undefined;
        const label = parent ? `${parent.name} › ${category?.name}` : (category?.name ?? "?");
        perCategory.set(label, (perCategory.get(label) ?? 0) + t.amount);
      }

      const targets: RuleTargets = {
        needs: profile.needs_pct,
        wants: profile.wants_pct,
        savings: profile.savings_pct,
      };
      return ok({
        ciclo: { desde: cycle.start, hasta: cycle.end, hoy: today, dias_para_cobrar: cycle.daysUntilPayday },
        moneda: profile.currency,
        ingresos: round2(totals.income),
        gasto_total: round2(totals.needs + totals.wants),
        bloques: BUCKETS.map((b) => {
          const s = evaluateBucket(b, totals, targets, profile.alert_threshold_pct);
          return {
            bloque: b,
            gastado: round2(s.spent),
            limite: round2(s.limit),
            objetivo_pct: s.targetPct,
            real_pct: s.actualPct === null ? null : round2(s.actualPct),
            estado: s.level,
          };
        }),
        gasto_por_categoria: [...perCategory]
          .map(([categoria, gastado]) => ({ categoria, gastado: round2(gastado) }))
          .sort((a, b) => b.gastado - a.gastado),
      });
    },
  }),

  /* --- Movimientos -------------------------------------------------------- */
  tool({
    name: "crear_movimiento",
    description:
      "Registra un movimiento (gasto o ingreso; el tipo lo define la categoría). El importe es siempre positivo. " +
      "Si ya existe uno igual (misma cuenta, importe, fecha y descripción) no lo crea, salvo que allow_duplicate sea true.",
    schema: z.object({
      ...movementFields,
      description: movementFields.description.optional(),
      allow_duplicate: z.boolean().optional().describe("Crear aunque parezca duplicado"),
    }),
    hints: {},
    async run({ allow_duplicate, description, ...values }, { db, userId }) {
      const value = round2(values.amount);

      if (!allow_duplicate) {
        let query = db
          .from("transactions")
          .select("id")
          .eq("user_id", userId)
          .eq("account_id", values.account_id)
          .eq("amount", value)
          .eq("occurred_on", values.occurred_on);
        query = description ? query.eq("description", description) : query.is("description", null);
        const { data: existing } = await query.limit(1);
        if (existing && existing.length > 0) {
          return fail(
            "Ya existe un movimiento igual (misma cuenta, importe, fecha y descripción). " +
              "Si es otro distinto, vuelve a llamar con allow_duplicate: true.",
          );
        }
      }

      // user_id explícito: con la clave de servicio no hay auth.uid() para el default.
      // Los triggers validan que cuenta y categoría pertenezcan a ese usuario.
      const { data, error } = await db
        .from("transactions")
        .insert({ ...values, amount: value, description: description ?? null, user_id: userId })
        .select("id, kind, amount, occurred_on, description")
        .single();
      return error ? dbFail(error, "No se pudo guardar el movimiento.") : ok({ creado: data });
    },
  }),

  tool({
    name: "crear_compra_en_cuotas",
    description:
      "Registra una compra en cuotas con tarjeta de crédito, como en el banco: la deuda y la línea usada son por el TOTAL " +
      "desde el primer día, y el gasto del 50/30/20 de cada mes cuenta solo la cuota. Crea una cuota por mes (la primera en " +
      "la fecha de la compra). Si ya hay cuotas sueltas cargadas a mano de esta misma compra, pásalas en " +
      "reemplazar_movimiento_ids para borrarlas y no duplicar. Solo para cuentas de tipo tarjeta de crédito.",
    schema: z.object({
      account_id: uuid.describe("Tarjeta de crédito (UUID de listar_cuentas)"),
      category_id: uuid.describe("Categoría de gasto (UUID de listar_categorias)"),
      description: z.string().trim().min(1).max(160).describe("Comercio o detalle, p. ej. 'Nissei - PC trabajo'"),
      total: amount.describe("Precio TOTAL de la compra (no la cuota)"),
      installments: z.number().int().min(2).max(60).describe("Cantidad de cuotas"),
      first_on: isoDate.describe("Fecha de la compra / primera cuota (AAAA-MM-DD)"),
      reemplazar_movimiento_ids: z.array(uuid).max(20).optional().describe("Cuotas sueltas ya cargadas que este plan reemplaza"),
    }),
    hints: {},
    async run({ reemplazar_movimiento_ids, ...input }, { db, userId }) {
      const result = await createInstallmentPlan(db, userId, {
        ...input,
        total: round2(input.total),
        replace_transaction_ids: reemplazar_movimiento_ids,
      });
      if (!result.ok) return fail(result.error);
      return ok({
        creada: {
          plan_id: result.plan_id,
          cuotas: result.cuotas,
          cuota: result.cuota,
          total: result.total,
          primera: result.primera,
          ultima: result.ultima,
        },
      });
    },
  }),

  tool({
    name: "listar_compras_en_cuotas",
    description: "Compras en cuotas con lo que falta por facturar (id, cuotas pagadas y restantes, próxima cuota).",
    schema: z.object({}),
    hints: { readOnlyHint: true },
    async run(_input, { db, userId }) {
      const { data: plans, error } = await db
        .from("installment_plans")
        .select("id, description, account_id, total_amount, installments, first_on")
        .eq("user_id", userId)
        .order("first_on", { ascending: false });
      if (error) {
        return error.code === "42P01" || error.code === "PGRST205"
          ? fail("Falta aplicar la migración de compras en cuotas en Supabase.")
          : fail("No se pudieron leer las compras en cuotas.");
      }
      if (plans.length === 0) return ok([]);
      const { data: rows } = await db
        .from("transactions")
        .select("plan_id, installment_no, amount, occurred_on")
        .eq("user_id", userId)
        .in("plan_id", plans.map((p) => p.id))
        .order("installment_no");
      const today = todayIn((await db.from("profiles").select("timezone").eq("id", userId).maybeSingle()).data?.timezone ?? "UTC");
      return ok(
        plans.map((p) => {
          const cuotas = (rows ?? []).filter((r) => r.plan_id === p.id);
          const future = cuotas.filter((c) => c.occurred_on > today);
          return {
            id: p.id,
            descripcion: p.description,
            account_id: p.account_id,
            total: Number(p.total_amount),
            cuotas: p.installments,
            facturadas: cuotas.length - future.length,
            restantes: future.length,
            por_facturar: round2(future.reduce((s, c) => s + Number(c.amount), 0)),
            proxima: future[0] ? { fecha: future[0].occurred_on, importe: Number(future[0].amount) } : null,
          };
        }),
      );
    },
  }),

  tool({
    name: "eliminar_compra_en_cuotas",
    description: "Elimina una compra en cuotas completa (todas sus cuotas) de forma permanente. Confirma antes.",
    schema: z.object({ id: uuid.describe("id de listar_compras_en_cuotas") }),
    hints: { destructiveHint: true },
    async run({ id }, { db, userId }) {
      const { data, error } = await db.from("installment_plans").delete().eq("id", id).eq("user_id", userId).select("id");
      if (error) return dbFail(error, "No se pudo eliminar la compra en cuotas.");
      return data.length === 0 ? fail("No encontré esa compra en cuotas.") : ok("Compra en cuotas eliminada.");
    },
  }),

  tool({
    name: "actualizar_movimiento",
    description: "Corrige un movimiento existente (id de listar_movimientos_recientes). Solo cambia los campos indicados.",
    schema: z.object({
      id: uuid,
      amount: movementFields.amount.optional(),
      category_id: movementFields.category_id.optional(),
      account_id: movementFields.account_id.optional(),
      occurred_on: movementFields.occurred_on.optional(),
      description: movementFields.description.nullable().optional().describe("null para borrar la descripción"),
    }),
    hints: { idempotentHint: true },
    async run({ id, ...changes }, { db, userId }) {
      const values: TablesUpdate<"transactions"> = Object.fromEntries(
        Object.entries(changes).filter(([, v]) => v !== undefined),
      );
      if (values.amount !== undefined) values.amount = round2(values.amount);
      if (Object.keys(values).length === 0) return fail("No indicaste ningún campo para cambiar.");

      const { data, error } = await db
        .from("transactions")
        .update(values)
        .eq("id", id)
        .eq("user_id", userId)
        .select("id, kind, amount, occurred_on, description, account_id, category_id");
      if (error) return dbFail(error, "No se pudo actualizar el movimiento.");
      return data.length === 0 ? fail("No existe ese movimiento.") : ok({ actualizado: data[0] });
    },
  }),

  tool({
    name: "eliminar_movimiento",
    description: "Elimina un movimiento de forma permanente. Confirma con el usuario antes de llamarlo.",
    schema: z.object({ id: uuid }),
    hints: { destructiveHint: true, idempotentHint: true },
    async run({ id }, { db, userId }) {
      const { data, error } = await db
        .from("transactions")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id, amount, occurred_on, description");
      if (error) return dbFail(error, "No se pudo eliminar el movimiento.");
      return data.length === 0 ? fail("No existe ese movimiento.") : ok({ eliminado: data[0] });
    },
  }),

  /* --- Transferencias ----------------------------------------------------- */
  tool({
    name: "crear_transferencia",
    description:
      "Mueve dinero de una cuenta a otra (p. ej. pagar la tarjeta de crédito desde la cuenta bancaria). " +
      "NO cuenta como gasto ni ingreso, así que no afecta el 50/30/20. Usa esto para pagos de tarjeta, " +
      "retiros de efectivo y traspasos; no crear_movimiento.",
    schema: z.object({
      from_account_id: uuid.describe("Cuenta de origen (UUID de listar_cuentas)"),
      to_account_id: uuid.describe("Cuenta de destino"),
      amount: amount.describe("Importe positivo"),
      occurred_on: isoDate.describe("Fecha AAAA-MM-DD"),
      description: z.string().trim().max(200).optional(),
    }),
    hints: {},
    async run({ description, ...values }, { db, userId }) {
      if (values.from_account_id === values.to_account_id) return fail("El origen y el destino deben ser distintos.");
      const { data, error } = await db
        .from("transfers")
        .insert({ ...values, amount: round2(values.amount), description: description ?? null, user_id: userId })
        .select("id, from_account_id, to_account_id, amount, occurred_on, description")
        .single();
      if (error) {
        return error.code === "42P01" || error.code === "PGRST205"
          ? fail("Falta aplicar la migración de transferencias en Supabase.")
          : dbFail(error, "No se pudo guardar la transferencia.");
      }
      return ok({ creada: data });
    },
  }),

  tool({
    name: "listar_transferencias",
    description: "Últimas transferencias entre cuentas (con id, para poder eliminarlas).",
    schema: z.object({ limit: z.number().int().min(1).max(50).optional().describe("Por defecto 10") }),
    hints: { readOnlyHint: true },
    async run({ limit }, { db, userId }) {
      const { data, error } = await db
        .from("transfers")
        .select("id, from_account_id, to_account_id, amount, occurred_on, description")
        .eq("user_id", userId)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit ?? 10);
      return error ? fail("No se pudieron leer las transferencias.") : ok(data);
    },
  }),

  tool({
    name: "eliminar_transferencia",
    description: "Elimina una transferencia de forma permanente (los saldos vuelven a como estaban). Confirma antes.",
    schema: z.object({ id: uuid }),
    hints: { destructiveHint: true, idempotentHint: true },
    async run({ id }, { db, userId }) {
      const { data, error } = await db.from("transfers").delete().eq("id", id).eq("user_id", userId).select("id");
      if (error) return dbFail(error, "No se pudo eliminar la transferencia.");
      return data.length === 0 ? fail("No existe esa transferencia.") : ok({ eliminada: id });
    },
  }),

  /* --- Cuentas ------------------------------------------------------------ */
  tool({
    name: "guardar_cuenta",
    description:
      "Crea una cuenta, o la edita si se indica id. Para archivar/reactivar usa archivada. " +
      "El saldo inicial puede ser negativo (deuda previa de una tarjeta).",
    schema: z.object({
      id: uuid.optional().describe("Omitir para crear"),
      name: z.string().trim().min(1).max(60).optional(),
      type: z.enum(ACCOUNT_TYPE_VALUES).optional(),
      initial_balance: z.number().optional(),
      credit_limit: z.number().positive().nullable().optional().describe("Límite de una tarjeta de crédito; null lo quita"),
      archivada: z.boolean().optional(),
    }),
    hints: { idempotentHint: true },
    async run({ id, name, type, initial_balance, credit_limit, archivada }, { db, userId }) {
      const values = {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(initial_balance !== undefined && { initial_balance: round2(initial_balance) }),
        ...(credit_limit !== undefined && { credit_limit: credit_limit === null ? null : round2(credit_limit) }),
        ...(archivada !== undefined && { is_archived: archivada }),
      };

      if (!id) {
        if (!name || !type) return fail("Para crear una cuenta hacen falta name y type.");
        const { data, error } = await db
          .from("accounts")
          .insert({ ...values, name, type, user_id: userId })
          .select("id, name, type, initial_balance")
          .single();
        return error ? dbFail(error, "No se pudo crear la cuenta (¿aplicaste la migración de límites?).") : ok({ creada: data });
      }

      if (Object.keys(values).length === 0) return fail("No indicaste ningún campo para cambiar.");
      const { data, error } = await db
        .from("accounts")
        .update(values)
        .eq("id", id)
        .eq("user_id", userId)
        .select("id, name, type, initial_balance, is_archived");
      if (error) return dbFail(error, "No se pudo actualizar la cuenta.");
      return data.length === 0 ? fail("No existe esa cuenta.") : ok({ actualizada: data[0] });
    },
  }),

  /* --- Categorías --------------------------------------------------------- */
  tool({
    name: "guardar_categoria",
    description:
      "Crea una categoría/subcategoría, o la edita si se indica id (el tipo no se puede cambiar). " +
      "Los gastos necesitan bloque (needs=esenciales, wants=flexibles, savings=ahorro) salvo que sean subcategoría, " +
      "que hereda el del padre. target_pct es un tope opcional como % de los ingresos del ciclo; null lo quita.",
    schema: z.object({
      id: uuid.optional().describe("Omitir para crear"),
      name: z.string().trim().min(1).max(60).optional(),
      kind: z.enum(["income", "expense"]).optional().describe("Obligatorio al crear"),
      parent_id: uuid.nullable().optional().describe("Categoría padre (solo un nivel)"),
      bucket: bucketEnum.optional(),
      target_pct: z.number().gt(0).max(100).nullable().optional(),
    }),
    hints: { idempotentHint: true },
    async run({ id, name, kind, parent_id, bucket, target_pct }, { db, userId }) {
      if (!id) {
        if (!name || !kind) return fail("Para crear una categoría hacen falta name y kind.");
        if (kind === "expense" && !bucket && !parent_id) return fail("Los gastos necesitan bloque (bucket).");
        const { data, error } = await db
          .from("categories")
          .insert({
            user_id: userId,
            name,
            kind,
            parent_id: parent_id ?? null,
            bucket: kind === "expense" ? (bucket ?? null) : null,
            target_pct: kind === "expense" ? (target_pct ?? null) : null,
          })
          .select("id, name, kind, bucket, target_pct, parent_id")
          .single();
        return error ? dbFail(error, "No se pudo crear la categoría.") : ok({ creada: data });
      }

      const values = {
        ...(name !== undefined && { name }),
        ...(parent_id !== undefined && { parent_id }),
        ...(bucket !== undefined && { bucket }),
        ...(target_pct !== undefined && { target_pct }),
      };
      if (Object.keys(values).length === 0) return fail("No indicaste ningún campo para cambiar.");
      const { data, error } = await db
        .from("categories")
        .update(values)
        .eq("id", id)
        .eq("user_id", userId)
        .select("id, name, kind, bucket, target_pct, parent_id");
      if (error) return dbFail(error, "No se pudo actualizar la categoría.");
      return data.length === 0 ? fail("No existe esa categoría.") : ok({ actualizada: data[0] });
    },
  }),

  /* --- Presupuestos ------------------------------------------------------- */
  tool({
    name: "listar_presupuestos",
    description: "Lista los presupuestos. category_id null = presupuesto global; period_start null = recurrente.",
    schema: noArgs,
    hints: { readOnlyHint: true },
    async run(_args, { db, userId }) {
      const { data, error } = await db
        .from("budgets")
        .select("id, category_id, period_start, amount")
        .eq("user_id", userId)
        .order("created_at");
      return error ? fail("No se pudieron leer los presupuestos.") : ok(data);
    },
  }),

  tool({
    name: "guardar_presupuesto",
    description:
      "Crea un presupuesto, o cambia su importe si se indica id. category_id omitido = presupuesto global de gasto. " +
      "recurrente=true (por defecto) aplica a todos los ciclos; false lo limita al ciclo actual.",
    schema: z.object({
      id: uuid.optional(),
      category_id: uuid.nullable().optional().describe("Solo categorías de gasto"),
      amount: amount,
      recurrente: z.boolean().optional(),
    }),
    hints: { idempotentHint: true },
    async run({ id, category_id, amount: value, recurrente }, ctx) {
      const { db, userId } = ctx;
      if (id) {
        const { data, error } = await db
          .from("budgets")
          .update({ amount: round2(value) })
          .eq("id", id)
          .eq("user_id", userId)
          .select("id, category_id, period_start, amount");
        if (error) return dbFail(error, "No se pudo actualizar el presupuesto.");
        return data.length === 0 ? fail("No existe ese presupuesto.") : ok({ actualizado: data[0] });
      }

      let periodStart: string | null = null;
      if (recurrente === false) {
        const profile = await getProfile(ctx);
        if (!profile) return fail("No se encontró el perfil del usuario.");
        periodStart = getPayCycle(todayIn(profile.timezone), profile.payday).start;
      }
      const { data, error } = await db
        .from("budgets")
        .insert({ user_id: userId, category_id: category_id ?? null, amount: round2(value), period_start: periodStart })
        .select("id, category_id, period_start, amount")
        .single();
      return error ? dbFail(error, "No se pudo crear el presupuesto.") : ok({ creado: data });
    },
  }),

  tool({
    name: "eliminar_presupuesto",
    description: "Elimina un presupuesto de forma permanente. Confirma con el usuario antes de llamarlo.",
    schema: z.object({ id: uuid }),
    hints: { destructiveHint: true, idempotentHint: true },
    async run({ id }, { db, userId }) {
      const { data, error } = await db.from("budgets").delete().eq("id", id).eq("user_id", userId).select("id");
      if (error) return dbFail(error, "No se pudo eliminar el presupuesto.");
      return data.length === 0 ? fail("No existe ese presupuesto.") : ok({ eliminado: id });
    },
  }),

  /* --- Ajustes ------------------------------------------------------------ */
  tool({
    name: "obtener_ajustes",
    description: "Ajustes del perfil: moneda, zona horaria, día de cobro, reparto 50/30/20 y umbral de alerta.",
    schema: noArgs,
    hints: { readOnlyHint: true },
    async run(_args, ctx) {
      const p = await getProfile(ctx);
      if (!p) return fail("No se encontró el perfil del usuario.");
      return ok({
        currency: p.currency,
        timezone: p.timezone,
        payday: p.payday,
        needs_pct: p.needs_pct,
        wants_pct: p.wants_pct,
        savings_pct: p.savings_pct,
        alert_threshold_pct: p.alert_threshold_pct,
      });
    },
  }),

  tool({
    name: "actualizar_ajustes",
    description:
      "Cambia ajustes del perfil; solo se modifican los campos indicados. needs_pct + wants_pct + savings_pct " +
      "deben sumar 100: si cambias uno, indica también los otros para que cuadre.",
    schema: z.object({
      currency: z.string().regex(/^[A-Z]{3}$/, "Código ISO de 3 letras, p. ej. PYG").optional(),
      timezone: z.string().optional().describe("Zona horaria IANA, p. ej. America/Asuncion"),
      payday: z.number().int().min(1).max(28).optional(),
      needs_pct: z.number().min(0).max(100).optional(),
      wants_pct: z.number().min(0).max(100).optional(),
      savings_pct: z.number().min(0).max(100).optional(),
      alert_threshold_pct: z.number().int().min(50).max(100).optional(),
    }),
    hints: { idempotentHint: true },
    async run(changes, ctx) {
      const values: TablesUpdate<"profiles"> = Object.fromEntries(
        Object.entries(changes).filter(([, v]) => v !== undefined),
      );
      if (Object.keys(values).length === 0) return fail("No indicaste ningún campo para cambiar.");

      if (changes.timezone) {
        try {
          new Intl.DateTimeFormat("en", { timeZone: changes.timezone });
        } catch {
          return fail("Zona horaria inválida.");
        }
      }

      const current = await getProfile(ctx);
      if (!current) return fail("No se encontró el perfil del usuario.");
      const merged = { ...current, ...values } as typeof current;
      const sum = merged.needs_pct + merged.wants_pct + merged.savings_pct;
      if (Math.abs(sum - 100) > 0.001) {
        return fail(
          `El reparto debe sumar 100 y con esos valores suma ${round2(sum)} ` +
            `(esenciales ${merged.needs_pct}, flexibles ${merged.wants_pct}, ahorro ${merged.savings_pct}). ` +
            "Indica los tres porcentajes.",
        );
      }

      const { data, error } = await ctx.db
        .from("profiles")
        .update(values)
        .eq("id", ctx.userId)
        .select("currency, timezone, payday, needs_pct, wants_pct, savings_pct, alert_threshold_pct")
        .single();
      return error ? dbFail(error, "No se pudieron guardar los ajustes.") : ok({ ajustes: data });
    },
  }),
  /* --- Súper app: hábitos, entrenamiento y nutrición ---------------------- */
  tool({
    name: "resumen_dia_salud",
    description:
      "Resumen de un día (por defecto hoy) de hábitos, nutrición y entrenamiento: progreso de cada hábito, " +
      "calorías y macros frente a la meta, entrenamientos con sus series, ánimo/energía y peso corporal.",
    schema: z.object({ fecha: isoDate.optional().describe("AAAA-MM-DD; por defecto hoy") }),
    hints: { readOnlyHint: true },
    async run({ fecha }, ctx) {
      const profile = await getProfile(ctx);
      if (!profile) return fail("No se encontró el perfil del usuario.");
      const day = fecha ?? todayIn(profile.timezone);
      const { db, userId } = ctx;

      const [habits, logs, meals, goals, workouts, checkin, weight] = await Promise.all([
        db.from("habits").select("id, name, emoji, unit, target, goal, days").eq("user_id", userId).eq("is_archived", false).order("position"),
        db.from("habit_logs").select("habit_id, amount").eq("user_id", userId).eq("day", day),
        db.from("meal_entries").select("meal, name, servings, kcal, protein, carbs, fat").eq("user_id", userId).eq("day", day),
        db.from("nutrition_goals").select("kcal, protein_g, carbs_g, fat_g").eq("user_id", userId).maybeSingle(),
        db.from("workouts").select("id, name, finished_at").eq("user_id", userId).eq("day", day),
        db.from("daily_checkins").select("mood, energy").eq("user_id", userId).eq("day", day).maybeSingle(),
        db.from("body_weights").select("day, weight").eq("user_id", userId).lte("day", day).order("day", { ascending: false }).limit(1),
      ]);
      if (habits.error) return dbFail(habits.error, "No se pudieron leer los hábitos (¿falta la migración?).");

      const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
      const totals = new Map<string, number>();
      for (const l of logs.data ?? []) totals.set(l.habit_id, (totals.get(l.habit_id) ?? 0) + Number(l.amount));

      const sum = (k: "kcal" | "protein" | "carbs" | "fat") =>
        round2((meals.data ?? []).reduce((s, m) => s + Number(m[k]) * Number(m.servings), 0));

      const workoutIds = (workouts.data ?? []).map((w) => w.id);
      const { data: sets } =
        workoutIds.length > 0
          ? await db.from("workout_sets").select("workout_id, exercise_id, weight, reps").eq("user_id", userId).in("workout_id", workoutIds)
          : { data: [] as { workout_id: string; exercise_id: string; weight: number; reps: number }[] };
      const exerciseIds = [...new Set((sets ?? []).map((s) => s.exercise_id))];
      const { data: exercises } =
        exerciseIds.length > 0 ? await db.from("exercises").select("id, name").in("id", exerciseIds) : { data: [] as { id: string; name: string }[] };
      const exerciseName = new Map((exercises ?? []).map((e) => [e.id, e.name]));

      return ok({
        fecha: day,
        habitos: (habits.data ?? [])
          .filter((h) => h.days.includes(weekday))
          .map((h) => {
            const total = totals.get(h.id) ?? 0;
            const target = Number(h.target);
            return {
              id: h.id,
              habito: `${h.emoji} ${h.name}`,
              total,
              meta: target,
              unidad: h.unit ?? "hecho",
              tipo: h.goal === "at_most" ? "máximo" : "mínimo",
              cumplido: h.goal === "at_most" ? total <= target : total >= target,
            };
          }),
        nutricion: {
          consumido: { kcal: sum("kcal"), proteina_g: sum("protein"), carbos_g: sum("carbs"), grasas_g: sum("fat") },
          meta: goals.data ?? null,
          comidas: (meals.data ?? []).map((m) => ({ momento: m.meal, nombre: m.name, porciones: Number(m.servings), kcal: round2(Number(m.kcal) * Number(m.servings)) })),
        },
        entrenamientos: (workouts.data ?? []).map((w) => ({
          nombre: w.name,
          terminado: w.finished_at !== null,
          series: (sets ?? [])
            .filter((s) => s.workout_id === w.id)
            .map((s) => ({ ejercicio: exerciseName.get(s.exercise_id), peso_kg: Number(s.weight), reps: s.reps })),
        })),
        animo: checkin.data ?? null,
        ultimo_peso: weight.data?.[0] ? { fecha: weight.data[0].day, kg: Number(weight.data[0].weight) } : null,
      });
    },
  }),

  tool({
    name: "listar_habitos",
    description: "Lista los hábitos activos (id, nombre, unidad, meta, botones rápidos, días 0=lun…6=dom) con el total de hoy.",
    schema: noArgs,
    hints: { readOnlyHint: true },
    async run(_args, ctx) {
      const profile = await getProfile(ctx);
      const day = todayIn(profile?.timezone ?? "UTC");
      const [habits, logs] = await Promise.all([
        ctx.db.from("habits").select("id, name, emoji, unit, target, steps, goal, days").eq("user_id", ctx.userId).eq("is_archived", false).order("position"),
        ctx.db.from("habit_logs").select("habit_id, amount").eq("user_id", ctx.userId).eq("day", day),
      ]);
      if (habits.error) return dbFail(habits.error, "No se pudieron leer los hábitos (¿falta la migración?).");
      const totals = new Map<string, number>();
      for (const l of logs.data ?? []) totals.set(l.habit_id, (totals.get(l.habit_id) ?? 0) + Number(l.amount));
      return ok(
        habits.data.map((h) => ({
          id: h.id,
          nombre: `${h.emoji} ${h.name}`,
          unidad: h.unit ?? "marcar hecho",
          meta: Number(h.target),
          tipo: h.goal === "at_most" ? "no pasar de" : "llegar a",
          botones: h.steps.map(Number),
          dias: h.days,
          hoy: totals.get(h.id) ?? 0,
        })),
      );
    },
  }),

  tool({
    name: "registrar_habito",
    description:
      "Registra avance de un hábito. Indica habit_id (de listar_habitos) o el nombre aproximado. " +
      "modo 'sumar' (por defecto) agrega la cantidad; 'fijar' reemplaza el total del día. " +
      "Para hábitos de marcar hecho no hace falta cantidad. Ej.: agua 500 (ml), leer 10 (páginas).",
    schema: z.object({
      habit_id: uuid.optional(),
      nombre: z.string().trim().min(1).max(60).optional().describe("Nombre o parte del nombre del hábito"),
      cantidad: z.number().min(0).max(100_000_000).optional(),
      modo: z.enum(["sumar", "fijar"]).optional(),
      fecha: isoDate.optional(),
    }),
    hints: {},
    async run({ habit_id, nombre, cantidad, modo = "sumar", fecha }, ctx) {
      if (!habit_id && !nombre) return fail("Indica habit_id o nombre.");
      const profile = await getProfile(ctx);
      const day = fecha ?? todayIn(profile?.timezone ?? "UTC");

      let query = ctx.db.from("habits").select("id, name, emoji, unit, target, steps").eq("user_id", ctx.userId).eq("is_archived", false);
      query = habit_id ? query.eq("id", habit_id) : query.ilike("name", `%${nombre!.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      const { data: found, error } = await query.limit(5);
      if (error) return dbFail(error, "No se pudieron leer los hábitos.");
      if (found.length === 0) return fail("No encontré ese hábito. Usa listar_habitos para ver los nombres.");
      if (found.length > 1) return fail(`Hay varios que coinciden: ${found.map((h) => h.name).join(", ")}. Sé más específico o usa habit_id.`);
      const habit = found[0]!;

      const amount = cantidad ?? (habit.unit === null ? 1 : Number(habit.steps[0] ?? 1));
      if (modo === "fijar") {
        await ctx.db.from("habit_logs").delete().eq("user_id", ctx.userId).eq("habit_id", habit.id).eq("day", day);
      }
      if (amount > 0) {
        const { error: insertError } = await ctx.db.from("habit_logs").insert({ user_id: ctx.userId, habit_id: habit.id, day, amount });
        if (insertError) return dbFail(insertError, "No se pudo registrar.");
      }
      const { data: logs } = await ctx.db.from("habit_logs").select("amount").eq("user_id", ctx.userId).eq("habit_id", habit.id).eq("day", day);
      const total = (logs ?? []).reduce((s, l) => s + Number(l.amount), 0);
      return ok({ habito: `${habit.emoji} ${habit.name}`, fecha: day, total_del_dia: total, meta: Number(habit.target), unidad: habit.unit ?? "hecho" });
    },
  }),

  tool({
    name: "registrar_comida",
    description:
      "Registra un alimento o comida. Los valores (kcal, proteína, carbos, grasas) son POR PORCIÓN; porciones multiplica. " +
      "Si el usuario no da macros, estímalos con valores típicos y díselo. momento: desayuno, almuerzo, merienda, cena o snack.",
    schema: z.object({
      nombre: z.string().trim().min(1).max(80),
      momento: z.enum(["desayuno", "almuerzo", "merienda", "cena", "snack"]),
      kcal: z.number().min(0).max(9999),
      proteina: z.number().min(0).max(9999).optional(),
      carbos: z.number().min(0).max(9999).optional(),
      grasas: z.number().min(0).max(9999).optional(),
      porciones: z.number().positive().max(50).optional(),
      porcion: z.string().trim().max(40).optional().describe("Ej.: '100 g', '1 plato'"),
      fecha: isoDate.optional(),
    }),
    hints: {},
    async run(args, ctx) {
      const profile = await getProfile(ctx);
      const day = args.fecha ?? todayIn(profile?.timezone ?? "UTC");
      const { data, error } = await ctx.db
        .from("meal_entries")
        .insert({
          user_id: ctx.userId,
          day,
          meal: args.momento,
          name: args.nombre,
          serving: args.porcion ?? null,
          servings: args.porciones ?? 1,
          kcal: args.kcal,
          protein: args.proteina ?? 0,
          carbs: args.carbos ?? 0,
          fat: args.grasas ?? 0,
        })
        .select("id, day, meal, name, servings, kcal")
        .single();
      if (error) return dbFail(error, "No se pudo registrar la comida (¿falta la migración?).");

      const { data: dayMeals } = await ctx.db.from("meal_entries").select("kcal, servings").eq("user_id", ctx.userId).eq("day", day);
      const { data: goals } = await ctx.db.from("nutrition_goals").select("kcal").eq("user_id", ctx.userId).maybeSingle();
      const total = round2((dayMeals ?? []).reduce((s, m) => s + Number(m.kcal) * Number(m.servings), 0));
      return ok({ creado: data, kcal_del_dia: total, meta_kcal: goals?.kcal ?? null });
    },
  }),

  tool({
    name: "registrar_peso_corporal",
    description: "Guarda el peso corporal (kg) de un día (por defecto hoy). Si ya había uno ese día, lo reemplaza.",
    schema: z.object({ kg: z.number().min(20).max(400), fecha: isoDate.optional() }),
    hints: { idempotentHint: true },
    async run({ kg, fecha }, ctx) {
      const profile = await getProfile(ctx);
      const day = fecha ?? todayIn(profile?.timezone ?? "UTC");
      const { error } = await ctx.db.from("body_weights").upsert({ user_id: ctx.userId, day, weight: round2(kg) }, { onConflict: "user_id,day" });
      return error ? dbFail(error, "No se pudo guardar el peso.") : ok({ fecha: day, kg: round2(kg) });
    },
  }),

  tool({
    name: "registrar_series",
    description:
      "Registra series de un ejercicio de gimnasio (peso en kg y repeticiones). Usa el entrenamiento de ese día si existe; " +
      "si no, crea uno ('Entreno libre'). Si el ejercicio no existe lo crea. Para peso corporal usa peso 0.",
    schema: z.object({
      ejercicio: z.string().trim().min(1).max(80),
      series: z.array(z.object({ peso: z.number().min(0).max(999), reps: z.number().int().min(1).max(999) })).min(1).max(20),
      fecha: isoDate.optional(),
    }),
    hints: {},
    async run({ ejercicio, series, fecha }, ctx) {
      const { db, userId } = ctx;
      const profile = await getProfile(ctx);
      const day = fecha ?? todayIn(profile?.timezone ?? "UTC");

      const escaped = ejercicio.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data: matches, error } = await db.from("exercises").select("id, name").eq("user_id", userId).ilike("name", `%${escaped}%`).limit(5);
      if (error) return dbFail(error, "No se pudieron leer los ejercicios (¿falta la migración?).");
      let exercise = matches.find((e) => e.name.toLowerCase() === ejercicio.toLowerCase()) ?? (matches.length === 1 ? matches[0] : undefined);
      if (!exercise && matches.length > 1) {
        return fail(`Coinciden varios ejercicios: ${matches.map((e) => e.name).join(", ")}. Indica el nombre exacto.`);
      }
      if (!exercise) {
        const { data: created, error: createError } = await db
          .from("exercises")
          .insert({ user_id: userId, name: ejercicio, muscle: libraryMuscle(ejercicio) })
          .select("id, name")
          .single();
        if (createError) return dbFail(createError, "No se pudo crear el ejercicio.");
        exercise = created;
      }

      const { data: existing } = await db
        .from("workouts")
        .select("id, name")
        .eq("user_id", userId)
        .eq("day", day)
        .order("started_at", { ascending: false })
        .limit(1);
      let workout = existing?.[0];
      if (!workout) {
        const { data: created, error: workoutError } = await db
          .from("workouts")
          .insert({ user_id: userId, day, name: "Entreno libre" })
          .select("id, name")
          .single();
        if (workoutError) return dbFail(workoutError, "No se pudo crear el entrenamiento.");
        workout = created;
      }

      const { error: setsError } = await db.from("workout_sets").insert(
        series.map((s) => ({ user_id: userId, workout_id: workout.id, exercise_id: exercise.id, weight: round2(s.peso), reps: s.reps })),
      );
      if (setsError) return dbFail(setsError, "No se pudieron guardar las series.");
      return ok({ fecha: day, entrenamiento: workout.name, ejercicio: exercise.name, series_guardadas: series.length });
    },
  }),

];

/* -------------------------------------------------------------------------- */
/* Registro                                                                   */
/* -------------------------------------------------------------------------- */

export const TOOLS = allTools.map((t) => {
  const inputSchema = z.toJSONSchema(t.schema, { io: "input" }) as Record<string, unknown>;
  delete inputSchema.$schema;
  return { name: t.name, description: t.description, inputSchema, annotations: t.hints };
});

const byName = new Map<string, (typeof allTools)[number]>(allTools.map((t) => [t.name, t]));

/** Ejecuta una herramienta en nombre de `userId` (el único usuario de la app). */
export async function callTool(name: string, args: unknown, userId: string): Promise<ToolResult> {
  const found = byName.get(name);
  if (!found) return fail(`Herramienta desconocida: ${name}`);

  const parsed = found.schema.safeParse(args ?? {});
  if (!parsed.success) return fail(`Argumentos inválidos: ${z.prettifyError(parsed.error)}`);

  return (found.run as (a: unknown, c: Ctx) => Promise<ToolResult>)(parsed.data, { db: createAdminClient(), userId });
}
