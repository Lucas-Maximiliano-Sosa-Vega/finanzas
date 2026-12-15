"use client";

import { ArrowDownLeftIcon, ArrowUpRightIcon } from "lucide-react";
import { useId, useState } from "react";

import { ConfirmDelete } from "@/components/forms/confirm-delete";
import { FIELD_CONTROL, Field } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";
import { FormFooter, SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryOptions } from "@/features/categories/components/category-options";
import type { Category } from "@/features/categories/tree";
import type { Account } from "@/features/shared/queries";
import { useFormAction } from "@/hooks/use-form-action";
import { cn } from "@/lib/utils";
import type { Enums } from "@/types/database";

import { INSTALLMENT_CHOICES, buildSchedule } from "@/features/installments/schedule";
import { formatShortDate } from "@/lib/format";

import { deleteInstallmentPlan, deleteTransaction, saveTransaction } from "../actions";
import type { TransactionRow } from "../queries";

type Kind = Enums<"transaction_kind">;

export interface TransactionFormProps {
  accounts: Account[];
  categories: Category[];
  today: string;
  transaction?: TransactionRow;
  defaultKind?: Kind;
  trigger: React.ReactNode;
}

export function TransactionFormDialog({ trigger, transaction, defaultKind, ...props }: TransactionFormProps) {
  const [open, setOpen] = useState(false);
  const title = transaction
    ? "Editar movimiento"
    : defaultKind === "income"
      ? "Registrar ingreso"
      : defaultKind === "expense"
        ? "Registrar gasto"
        : "Nuevo movimiento";

  return (
    <FormDialog open={open} onOpenChange={setOpen} trigger={trigger} title={title}>
      {/* Se monta al abrir: el formulario empieza limpio cada vez. */}
      {open && (
        <TransactionForm {...props} transaction={transaction} defaultKind={defaultKind} onDone={() => setOpen(false)} />
      )}
    </FormDialog>
  );
}

const KINDS = [
  {
    value: "expense",
    label: "Gasto",
    hint: "Dinero que sale",
    icon: ArrowUpRightIcon,
    active: "border-danger bg-danger-soft text-danger",
  },
  {
    value: "income",
    label: "Ingreso",
    hint: "Dinero que entra",
    icon: ArrowDownLeftIcon,
    active: "border-success bg-success-soft text-success",
  },
] as const;

function TransactionForm({
  accounts,
  categories,
  today,
  transaction,
  defaultKind = "expense",
  onDone,
}: Omit<TransactionFormProps, "trigger"> & { onDone: () => void }) {
  const { onSubmit, pending, errors } = useFormAction(saveTransaction, onDone);
  const [kind, setKind] = useState<Kind>(transaction?.kind ?? defaultKind);
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? "");
  const id = useId();

  const activeAccounts = accounts.filter((a) => !a.is_archived || a.id === transaction?.account_id);
  const [accountId, setAccountId] = useState(transaction?.account_id ?? activeAccounts[0]?.id ?? "");
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : "");
  const [date, setDate] = useState(transaction?.occurred_on ?? today);
  const [installments, setInstallments] = useState(0);
  const [custom, setCustom] = useState(false);

  // Solo los gastos nuevos con tarjeta de crédito se pueden repartir en cuotas.
  const canSplit = !transaction && kind === "expense" && accounts.find((a) => a.id === accountId)?.type === "credit_card";
  const splitting = canSplit && installments >= 2;
  const total = Number(amount.replace(",", "."));
  const plan = splitting && total > 0 ? buildSchedule(total, installments, date) : null;
  const money = new Intl.NumberFormat("es-PY", { maximumFractionDigits: 2 });

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {transaction && <input type="hidden" name="id" value={transaction.id} />}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">¿Qué quieres registrar?</legend>
        <div className="grid grid-cols-2 gap-3">
          {KINDS.map(({ value, label, hint, icon: Icon, active }) => {
            const selected = kind === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  if (selected) return;
                  setKind(value);
                  setCategoryId("");
                }}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border-2 px-3 py-3 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected ? active : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-6" aria-hidden />
                <span className="text-base font-semibold">{label}</span>
                <span className="text-xs">{hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {transaction?.plan_id && (
        <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-primary">
          Esta es la cuota {transaction.installment_no} de una compra en cuotas. Si cambiás el importe o la fecha, solo se
          modifica esta cuota.
        </p>
      )}

      <Field label={splitting ? "¿Cuánto? (total de la compra)" : "¿Cuánto?"} htmlFor={`${id}-amount`} errors={errors.amount}>
        <Input
          id={`${id}-amount`}
          name="amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          required
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
          className="h-14 text-2xl font-semibold tabular-nums md:text-2xl"
          aria-invalid={Boolean(errors.amount)}
        />
      </Field>

      <Field label={kind === "expense" ? "¿En qué lo gastaste?" : "¿De dónde vino?"} htmlFor={`${id}-category`} errors={errors.category_id}>
        <Select name="category_id" value={categoryId} onValueChange={setCategoryId} required>
          <SelectTrigger id={`${id}-category`} className={cn("w-full", FIELD_CONTROL)} aria-invalid={Boolean(errors.category_id)}>
            <SelectValue placeholder="Elige una categoría" />
          </SelectTrigger>
          <SelectContent>
            <CategoryOptions categories={categories} kind={kind} />
          </SelectContent>
        </Select>
      </Field>

      <Field label={kind === "expense" ? "¿De qué cuenta salió?" : "¿A qué cuenta entró?"} htmlFor={`${id}-account`} errors={errors.account_id}>
        <Select
          name="account_id"
          value={accountId}
          onValueChange={(v) => {
            setAccountId(v);
            setInstallments(0);
            setCustom(false);
          }}
          required
        >
          <SelectTrigger id={`${id}-account`} className={cn("w-full", FIELD_CONTROL)} aria-invalid={Boolean(errors.account_id)}>
            <SelectValue placeholder="Elige una cuenta" />
          </SelectTrigger>
          <SelectContent>
            {activeAccounts.map((account) => (
              <SelectItem key={account.id} value={account.id} className="h-10 text-base">
                {account.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {canSplit && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">¿Cómo la pagás?</legend>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip selected={installments === 0 && !custom} onClick={() => { setInstallments(0); setCustom(false); }}>
              Contado
            </ChoiceChip>
            {INSTALLMENT_CHOICES.map((n) => (
              <ChoiceChip key={n} selected={installments === n && !custom} onClick={() => { setInstallments(n); setCustom(false); }}>
                {n} cuotas
              </ChoiceChip>
            ))}
            <ChoiceChip selected={custom} onClick={() => { setCustom(true); setInstallments(0); }}>
              Otra
            </ChoiceChip>
          </div>
          {custom && (
            <Input
              type="number"
              inputMode="numeric"
              min={2}
              max={60}
              placeholder="Cantidad de cuotas"
              onChange={(e) => setInstallments(Math.min(60, Math.max(0, Math.trunc(Number(e.target.value)) || 0)))}
              className={FIELD_CONTROL}
              aria-label="Cantidad de cuotas"
            />
          )}
          {splitting && <input type="hidden" name="installments" value={installments} />}
          {errors.installments && <p className="text-sm text-danger">{errors.installments[0]}</p>}
          {plan && (
            <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-primary">
              {installments} cuotas de <strong className="tabular-nums">{money.format(plan[0]!.amount)}</strong> · la última el{" "}
              {formatShortDate(plan.at(-1)!.date)}. La línea de la tarjeta baja {money.format(total)} de una vez, y tu gasto
              mensual cuenta solo la cuota.
            </p>
          )}
        </fieldset>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={splitting ? "Fecha de la compra" : "Fecha"} htmlFor={`${id}-date`} errors={errors.occurred_on}>
          <Input
            id={`${id}-date`}
            name="occurred_on"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={FIELD_CONTROL}
          />
        </Field>
        <Field label="Nota (opcional)" htmlFor={`${id}-description`} errors={errors.description}>
          <Input
            id={`${id}-description`}
            name="description"
            maxLength={200}
            defaultValue={transaction?.description ?? ""}
            placeholder={kind === "expense" ? "Ej: compra semanal" : "Ej: sueldo de septiembre"}
            className={FIELD_CONTROL}
          />
        </Field>
      </div>

      <FormFooter
        danger={
          transaction && (
            <div className="flex flex-wrap gap-2">
              <ConfirmDelete
                title="¿Eliminar este movimiento?"
                description="Se borrará para siempre. Esta acción no se puede deshacer."
                onConfirm={() => deleteTransaction(transaction.id)}
                onDeleted={onDone}
              />
              {transaction.plan_id && (
                <ConfirmDelete
                  label="Eliminar toda la compra"
                  title="¿Eliminar la compra completa?"
                  description="Se borran todas sus cuotas (pasadas y futuras) y la deuda vuelve a como estaba antes de la compra."
                  onConfirm={() => deleteInstallmentPlan(transaction.plan_id!)}
                  onDeleted={onDone}
                />
              )}
            </div>
          )
        }
      >
        <SubmitButton pending={pending}>{transaction ? "Guardar cambios" : "Guardar"}</SubmitButton>
      </FormFooter>
    </form>
  );
}

function ChoiceChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-11 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        selected ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
