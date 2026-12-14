"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  max?: number;
  /** Texto bajo el número ("kg", "reps"…). */
  unit?: string;
  label: string;
  /** Permite tocar el número para escribirlo (para saltos grandes). */
  editable?: boolean;
  size?: "md" | "lg";
  format?: (value: number) => string;
  className?: string;
}

const fmt = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });

/** − número + con botones grandes. Tocar el número permite escribirlo si hace falta. */
export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  unit,
  label,
  editable = true,
  size = "md",
  format = (v) => fmt.format(v),
  className,
}: StepperProps) {
  const [editing, setEditing] = useState(false);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));
  const big = size === "lg";
  const button = cn(
    "flex shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground transition active:scale-95 disabled:opacity-40",
    big ? "size-14" : "size-12",
  );

  return (
    <div className={cn("flex items-center gap-2", className)} role="group" aria-label={label}>
      <button
        type="button"
        className={button}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        aria-label={`Restar ${fmt.format(step)}`}
      >
        <MinusIcon className={big ? "size-6" : "size-5"} />
      </button>
      <div className="min-w-0 flex-1 text-center">
        {editing ? (
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            defaultValue={value}
            aria-label={label}
            onBlur={(e) => {
              const n = Number(e.currentTarget.value.replace(",", "."));
              if (Number.isFinite(n)) onChange(clamp(n));
              setEditing(false);
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={cn(
              "w-full rounded-xl border bg-background text-center font-semibold tabular-nums outline-none focus:ring-3 focus:ring-ring/50",
              big ? "h-14 text-3xl" : "h-12 text-2xl",
            )}
          />
        ) : (
          <button
            type="button"
            disabled={!editable}
            onClick={() => setEditing(true)}
            className="w-full rounded-xl py-1 disabled:cursor-default"
            aria-label={`${label}: ${format(value)}${unit ? ` ${unit}` : ""}. Tocar para escribir`}
          >
            <span className={cn("block leading-tight font-semibold tabular-nums", big ? "text-3xl" : "text-2xl")}>
              {format(value)}
            </span>
            {unit && <span className="block text-xs text-muted-foreground">{unit}</span>}
          </button>
        )}
      </div>
      <button
        type="button"
        className={button}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        aria-label={`Sumar ${fmt.format(step)}`}
      >
        <PlusIcon className={big ? "size-6" : "size-5"} />
      </button>
    </div>
  );
}
