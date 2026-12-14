"use client";

import { CheckIcon, Loader2Icon, ScaleIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Sparkline } from "@/components/life/sparkline";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import { formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { saveBodyWeight } from "../actions";

export function BodyWeightCard({ weights, today }: { weights: { day: string; weight: number }[]; today: string }) {
  const last = weights.at(-1);
  const [value, setValue] = useState(last?.weight ?? 70);
  const [pending, start] = useTransition();
  const loggedToday = last?.day === today;

  // Cambio desde el primer registro de los últimos 6 meses.
  const first = weights[0];
  const change = last && first && first.day !== last.day ? last.weight - first.weight : null;

  const save = () =>
    start(async () => {
      const result = await saveBodyWeight(value);
      if (result.status === "success") toast.success(`⚖️ ${formatQty(value)} kg guardado`);
      else toast.error(result.message);
    });

  return (
    <section className="space-y-4 rounded-3xl border bg-card p-4" aria-label="Peso corporal">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ScaleIcon className="size-5 text-muted-foreground" aria-hidden /> Peso corporal
          </h2>
          <p className="text-sm text-muted-foreground">
            {last ? `Último: ${formatQty(last.weight)} kg · ${loggedToday ? "hoy" : formatShortDate(last.day)}` : "Todavía no registraste tu peso."}
          </p>
        </div>
        {change !== null && (
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums",
              change > 0 ? "bg-info-soft text-primary" : change < 0 ? "bg-success-soft text-success" : "bg-muted",
            )}
          >
            {change > 0 ? "+" : ""}
            {formatQty(Math.round(change * 10) / 10)} kg
          </span>
        )}
      </div>
      {weights.length > 1 && <Sparkline values={weights.map((w) => w.weight)} label="Evolución del peso" className="w-full" />}
      <Stepper label="Peso de hoy" value={value} onChange={setValue} step={0.1} min={20} max={400} unit="kg" format={(v) => formatQty(v)} />
      <Button onClick={save} disabled={pending} variant={loggedToday ? "outline" : "default"} className="h-12 w-full rounded-2xl text-base">
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
        {loggedToday ? "Actualizar peso de hoy" : "Guardar peso de hoy"}
      </Button>
    </section>
  );
}
