import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  CreditCardIcon,
  PiggyBankIcon,
  WalletIcon,
} from "lucide-react";

import { StatCard } from "@/components/stat-card";
import type { MoneyPosition } from "@/features/dashboard/queries";
import type { CycleTotals } from "@/lib/finance/rule";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

interface SummaryTilesProps {
  totals: CycleTotals;
  money: MoneyPosition | null;
  currency: string;
  className?: string;
}

export function SummaryTiles({
  totals,
  money,
  currency,
  className,
}: SummaryTilesProps) {
  const spent = totals.needs + totals.wants;
  const leftOfPeriod = totals.income - spent - totals.savings;
  const real = money ? money.accounts - money.cardDebt : null;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Cobraste"
          value={formatCurrency(totals.income, currency)}
          icon={ArrowDownLeftIcon}
          tone="success"
        />
        <StatCard
          label="Gastaste en total"
          value={formatCurrency(spent, currency)}
          icon={ArrowUpRightIcon}
          tone="danger"
          hint={
            money
              ? `${formatCurrency(money.spentCash, currency)} de tu cuenta · ${formatCurrency(money.spentCredit, currency)} con tarjeta`
              : undefined
          }
        />
        <StatCard
          label="Ahorraste"
          value={formatCurrency(totals.savings, currency)}
          icon={PiggyBankIcon}
          tone="savings"
        />
        <StatCard
          label="Te queda del periodo"
          value={formatCurrency(leftOfPeriod, currency)}
          icon={WalletIcon}
          tone={leftOfPeriod < 0 ? "danger" : "info"}
          hint={
            leftOfPeriod < 0
              ? "Gastaste más de lo que cobraste"
              : "Lo que cobraste menos todo lo que gastaste"
          }
        />
      </div>

      {money && real !== null && (
        <section
          className="space-y-3 rounded-2xl border border-dashed p-4"
          aria-label="Tu plata hoy"
        >
          <div className="space-y-0.5">
            <h3 className="text-lg font-semibold">Tu plata hoy</h3>
            <p className="text-sm text-muted-foreground">
              Lo que tienes de verdad, sumando tus cuentas y descontando la
              tarjeta.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard
              label="En tus cuentas"
              value={formatCurrency(money.accounts, currency)}
              icon={BanknoteIcon}
              tone="info"
              hint="Débito y efectivo"
            />
            <StatCard
              label="Debes en la tarjeta"
              value={formatCurrency(money.cardDebt, currency)}
              icon={CreditCardIcon}
              tone={money.cardDebt > 0 ? "danger" : "info"}
              hint="Lo que falta pagar"
            />
          </div>
          <StatCard
            label="Te queda de verdad"
            value={formatCurrency(real, currency)}
            icon={WalletIcon}
            tone={real < 0 ? "danger" : "success"}
            hint={
              real < 0
                ? "Si pagaras hoy toda la tarjeta, te faltaría esto"
                : "Lo que te sobraría si pagaras hoy toda la tarjeta"
            }
          />
        </section>
      )}
    </div>
  );
}
