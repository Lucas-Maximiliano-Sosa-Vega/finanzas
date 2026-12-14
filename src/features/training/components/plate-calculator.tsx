"use client";

import { useState } from "react";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const BARS = [10, 15, 20];

const PLATE_STYLE: Record<number, { h: string; color: string }> = {
  25: { h: "h-20", color: "bg-red-500" },
  20: { h: "h-[4.5rem]", color: "bg-blue-500" },
  15: { h: "h-16", color: "bg-yellow-500" },
  10: { h: "h-14", color: "bg-green-500" },
  5: { h: "h-11", color: "bg-slate-300 dark:bg-slate-200" },
  2.5: { h: "h-9", color: "bg-slate-500" },
  1.25: { h: "h-7", color: "bg-slate-400" },
};

/** Discos por lado para llegar al peso total (voraz, de mayor a menor). */
export function platesPerSide(total: number, bar: number) {
  let rest = (total - bar) / 2;
  if (rest < 0) return null;
  const plates: number[] = [];
  for (const plate of PLATES) {
    while (rest + 1e-9 >= plate) {
      plates.push(plate);
      rest -= plate;
    }
  }
  return { plates, remainder: Math.round(rest * 100) / 100 };
}

/** Calculadora de discos: qué poner a cada lado de la barra. */
export function PlateCalculator({ weight, trigger }: { weight: number; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [bar, setBar] = useState(20);
  const result = platesPerSide(weight, bar);

  return (
    <BottomSheet open={open} onOpenChange={setOpen} trigger={trigger} title="Discos por lado" description={`Para ${formatQty(weight)} kg en total`}>
      <div className="space-y-5 pb-2">
        <div className="space-y-2">
          <p className="text-sm font-medium">Peso de la barra</p>
          <div className="flex gap-2">
            {BARS.map((b) => (
              <Chip key={b} selected={bar === b} onClick={() => setBar(b)} className="h-11 flex-1">
                {b} kg
              </Chip>
            ))}
          </div>
        </div>

        {result === null ? (
          <p className="rounded-2xl bg-muted p-4 text-center text-base text-muted-foreground">El peso es menor que la barra ({bar} kg).</p>
        ) : (
          <>
            <div className="flex items-center justify-center gap-0.5 rounded-3xl bg-muted/60 px-4 py-6" aria-hidden>
              <div className="h-3 w-10 rounded-sm bg-slate-400" />
              {[...result.plates].reverse().map((p, i) => (
                <div key={i} className={cn("w-3.5 rounded-sm", PLATE_STYLE[p]?.h, PLATE_STYLE[p]?.color)} />
              ))}
              <div className="h-4 w-24 rounded-sm bg-slate-500" />
            </div>
            <div className="text-center">
              {result.plates.length === 0 ? (
                <p className="text-xl font-semibold">Solo la barra</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">Cada lado</p>
                  <p className="text-2xl font-semibold tabular-nums">{result.plates.map((p) => formatQty(p)).join(" + ")}</p>
                </>
              )}
              {result.remainder > 0 && (
                <p className="mt-2 text-sm text-danger">Faltan {formatQty(result.remainder * 2)} kg: no hay disco más chico que 1,25.</p>
              )}
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
