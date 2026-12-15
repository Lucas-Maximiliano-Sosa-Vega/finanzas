import { CreditCardIcon } from "lucide-react";

import { Meter } from "@/components/meter";
import { formatCurrency, formatShortDate } from "@/lib/format";

import type { PlanSummary } from "../queries";

/** Compras en cuotas con saldo por facturar: lo que el banco ya descontó de tu línea pero aún no cobra. */
export function InstallmentsSection({ plans, currency }: { plans: PlanSummary[]; currency: string }) {
  if (plans.length === 0) return null;
  const pending = plans.reduce((s, p) => s + p.remainingAmount, 0);

  return (
    <section className="space-y-4" aria-label="Compras en cuotas">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <CreditCardIcon className="size-5 text-muted-foreground" aria-hidden /> Compras en cuotas
        </h2>
        <p className="text-sm text-muted-foreground">
          Por facturar: <strong className="text-foreground tabular-nums">{formatCurrency(pending, currency)}</strong>
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {plans.map((p) => (
          <li key={p.id} className="space-y-3 rounded-2xl border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">{p.description}</p>
                <p className="text-sm text-muted-foreground">
                  Cuota {p.paid}/{p.installments}
                  {p.next && ` · próxima ${formatShortDate(p.next.date)}`}
                </p>
              </div>
              <p className="shrink-0 text-right text-base font-semibold tabular-nums">{formatCurrency(p.next?.amount ?? 0, currency)}</p>
            </div>
            <Meter value={p.paid / p.installments} color="var(--primary)" label={`${p.paid} de ${p.installments} cuotas`} />
            <p className="text-sm text-muted-foreground">
              Faltan {p.remaining} {p.remaining === 1 ? "cuota" : "cuotas"} · {formatCurrency(p.remainingAmount, currency)} de {formatCurrency(p.total, currency)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
