import { ChevronLeftIcon, ReceiptTextIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CycleNav, resolveCycle } from "@/components/cycle-nav";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { getCurrentCycle, getProfile } from "@/features/settings/queries";
import { getCatalog } from "@/features/shared/queries";
import { TransactionsList } from "@/features/transactions/components/transactions-list";
import { listTransactions } from "@/features/transactions/queries";
import { BUCKET_META, BUCKETS, type Bucket } from "@/lib/finance/rule";
import { formatCurrency } from "@/lib/format";

export const metadata: Metadata = { title: "Detalle del reparto" };

function isBucket(value: string): value is Bucket {
  return (BUCKETS as readonly string[]).includes(value);
}

export default async function BucketDetailPage({ params, searchParams }: PageProps<"/bloque/[bucket]">) {
  const [{ bucket }, { ciclo }] = await Promise.all([params, searchParams]);
  if (!isBucket(bucket)) notFound();

  const [profile, { today, cycle: current }, catalog] = await Promise.all([
    getProfile(),
    getCurrentCycle(),
    getCatalog(),
  ]);
  const { start, end } = resolveCycle(ciclo, profile.payday, current.start);
  const all = await listTransactions(start, end);

  // Solo los gastos cuya categoría pertenece a este bloque (igual que el cálculo del reparto).
  const bucketByCategory = new Map(catalog.categories.map((c) => [c.id, c.bucket]));
  const transactions = all.filter((t) => t.kind === "expense" && bucketByCategory.get(t.category_id) === bucket);
  const total = transactions.reduce((sum, t) => sum + t.amount, 0);
  const { currency } = profile;
  const meta = BUCKET_META[bucket];

  return (
    <div className="space-y-10">
      <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
        <Link href="/#regla">
          <ChevronLeftIcon className="size-5" />
          Volver al resumen
        </Link>
      </Button>

      <PageHeader title={meta.label} description={meta.hint} />

      <section className="space-y-5" aria-label={`Gastos de ${meta.label}`}>
        <CycleNav basePath={`/bloque/${bucket}`} start={start} end={end} currentStart={current.start} />

        <StatCard
          label={bucket === "savings" ? "Ahorrado en el periodo" : "Gastado en el periodo"}
          value={formatCurrency(total, currency)}
          icon={ReceiptTextIcon}
          tone={bucket === "savings" ? "savings" : "danger"}
          hint={`${transactions.length} ${transactions.length === 1 ? "movimiento" : "movimientos"}`}
        />

        {transactions.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-16 text-center">
            <ReceiptTextIcon className="size-10 text-muted-foreground" aria-hidden />
            <p className="text-lg font-medium">No hay gastos en este bloque en este periodo</p>
          </div>
        ) : (
          <TransactionsList
            transactions={transactions}
            accounts={catalog.accounts}
            categories={catalog.categories}
            currency={currency}
            today={today}
          />
        )}
      </section>
    </div>
  );
}
