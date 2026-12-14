"use client";

import { CheckIcon, CopyIcon, DropletIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { ProgressRing } from "@/components/life/progress-ring";
import { Stepper } from "@/components/life/stepper";
import { Meter } from "@/components/meter";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/actions";
import { formatAmount, formatOne, formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { addMealEntry, copyMeals, deleteMealEntry, updateMealEntry } from "../actions";
import { MEALS, type FoodItem, type Meal } from "../foods";
import { totalsOf, type MealEntry, type SavedFood } from "../model";
import { FoodPicker, type NewEntry } from "./food-picker";

interface Goals {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

interface NutritionDayProps {
  day: string;
  yesterdayDay: string;
  isToday: boolean;
  defaultMeal: Meal;
  entries: MealEntry[];
  yesterday: MealEntry[];
  goals: Goals;
  frequent: (FoodItem & { servings: number })[];
  foods: SavedFood[];
  water: { habitId: string; name: string; emoji: string; total: number; target: number } | null;
}

type Patch = { kind: "add"; entry: MealEntry } | { kind: "update"; id: string; servings?: number; meal?: Meal } | { kind: "remove"; id: string };

const MACRO_COLORS = { protein: "#ef4444", carbs: "#f59e0b", fat: "#3b82f6" };

export function NutritionDay(props: NutritionDayProps) {
  const { day, yesterdayDay, isToday, defaultMeal, goals, frequent, foods, water, yesterday } = props;
  const [entries, apply] = useOptimistic(props.entries, (list, patch: Patch) => {
    if (patch.kind === "add") return [...list, patch.entry];
    if (patch.kind === "remove") return list.filter((e) => e.id !== patch.id);
    return list.map((e) => (e.id === patch.id ? { ...e, ...(patch.servings ? { servings: patch.servings } : {}), ...(patch.meal ? { meal: patch.meal } : {}) } : e));
  });

  const run = (patch: Patch | null, action: () => Promise<ActionState>, ok?: boolean) =>
    startTransition(async () => {
      if (patch) apply(patch);
      const result = await action();
      if (result.status === "error") toast.error(result.message);
      else if (ok) toast.success(result.message);
    });

  const add = (e: NewEntry) =>
    run(
      { kind: "add", entry: { id: `tmp-${Date.now()}`, day, meal: e.meal, name: e.name, serving: e.serving, servings: e.servings, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat } },
      () => addMealEntry({ day, meal: e.meal, name: e.name, serving: e.serving, servings: e.servings, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, save_food: e.save_food }),
      true,
    );

  const totals = totalsOf(entries);
  const left = goals.kcal - totals.kcal;

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-3xl border bg-card p-4" aria-label="Resumen del día">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={totals.kcal / goals.kcal}
            size={104}
            stroke={10}
            color={left < 0 ? "var(--status-critical)" : "var(--status-good)"}
            label="Calorías del día"
          >
            <span className="text-center leading-tight">
              <span className="block text-2xl font-semibold tabular-nums">{formatQty(Math.round(totals.kcal))}</span>
              <span className="block text-xs text-muted-foreground">de {formatQty(goals.kcal)}</span>
            </span>
          </ProgressRing>
          <div className="min-w-0 flex-1 space-y-1">
            <p className={cn("text-lg font-semibold", left < 0 && "text-danger")}>
              {left >= 0 ? `Te quedan ${formatQty(Math.round(left))} kcal` : `Te pasaste ${formatQty(Math.round(-left))} kcal`}
            </p>
            <p className="text-sm text-muted-foreground">
              {entries.length === 0 ? "Todavía no registraste comidas." : `${entries.length} ${entries.length === 1 ? "alimento" : "alimentos"}`}
            </p>
          </div>
        </div>
        <div className="space-y-2.5">
          <MacroBar label="Proteína" value={totals.protein} goal={goals.protein_g} color={MACRO_COLORS.protein} />
          <MacroBar label="Carbohidratos" value={totals.carbs} goal={goals.carbs_g} color={MACRO_COLORS.carbs} />
          <MacroBar label="Grasas" value={totals.fat} goal={goals.fat_g} color={MACRO_COLORS.fat} />
        </div>
      </section>

      <FoodPicker
        meal={defaultMeal}
        frequent={frequent}
        foods={foods}
        onAdd={add}
        trigger={
          <Button className="h-14 w-full rounded-2xl text-base">
            <PlusIcon className="size-5" /> Agregar comida
          </Button>
        }
      />

      {water && (
        <Link href="/habitos" className="flex items-center gap-3 rounded-3xl border bg-card p-4 transition hover:bg-muted/40">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-500">
            <DropletIcon className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {water.emoji} {water.name}
            </span>
            <span className="block text-sm text-muted-foreground tabular-nums">
              {formatAmount(water.total, "ml")} / {formatAmount(water.target, "ml")} · se registra en Hábitos
            </span>
          </span>
          <ProgressRing value={water.total / water.target} size={40} stroke={4} color="#0ea5e9" label="Agua del día" />
        </Link>
      )}

      {entries.length === 0 && yesterday.length > 0 && (
        <Button
          variant="outline"
          className="h-12 w-full rounded-2xl text-base"
          onClick={() => run(null, () => copyMeals(yesterdayDay, day), true)}
        >
          <CopyIcon /> Repetir todo lo de ayer ({formatQty(Math.round(totalsOf(yesterday).kcal))} kcal)
        </Button>
      )}

      <ul className="space-y-3">
        {MEALS.map((m) => {
          const items = entries.filter((e) => e.meal === m.value);
          const prev = yesterday.filter((e) => e.meal === m.value);
          const kcal = totalsOf(items).kcal;
          return (
            <li key={m.value} className="rounded-3xl border bg-card">
              <div className="flex items-center gap-3 p-4 pb-3">
                <span className="text-2xl" aria-hidden>
                  {m.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold">{m.label}</h2>
                  <p className="text-sm text-muted-foreground tabular-nums">{kcal > 0 ? `${formatQty(Math.round(kcal))} kcal` : "—"}</p>
                </div>
                {items.length === 0 && prev.length > 0 && (
                  <Button
                    variant="ghost"
                    className="h-10 rounded-full px-3 text-sm"
                    onClick={() => run(null, () => copyMeals(yesterdayDay, day, m.value), true)}
                  >
                    <CopyIcon /> Como ayer
                  </Button>
                )}
                <FoodPicker
                  meal={m.value}
                  frequent={frequent}
                  foods={foods}
                  onAdd={add}
                  trigger={
                    <Button size="icon" className="size-11 rounded-full" aria-label={`Agregar a ${m.label}`}>
                      <PlusIcon className="size-5" />
                    </Button>
                  }
                />
              </div>
              {items.length > 0 && (
                <ul className="divide-y border-t">
                  {items.map((e) => (
                    <li key={e.id}>
                      <EntrySheet entry={e} run={run}>
                        <button type="button" disabled={e.id.startsWith("tmp-")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 disabled:opacity-60">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{e.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {e.servings !== 1 && `${formatOne(e.servings)} × `}
                              {e.serving ?? "porción"} · P {formatOne(e.protein * e.servings)} · C {formatOne(e.carbs * e.servings)} · G{" "}
                              {formatOne(e.fat * e.servings)}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(e.kcal * e.servings)}</span>
                        </button>
                      </EntrySheet>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      {!isToday && <p className="text-center text-sm text-muted-foreground">Estás viendo un día anterior: lo que agregues queda en ese día.</p>}
    </div>
  );
}

function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatQty(Math.round(value))} / {goal} g
        </span>
      </div>
      <Meter value={goal > 0 ? value / goal : 0} color={value > goal * 1.1 ? "var(--status-critical)" : color} label={`${label}: ${Math.round(value)} de ${goal} g`} className="h-2.5" />
    </div>
  );
}

function EntrySheet({
  entry,
  run,
  children,
}: {
  entry: MealEntry;
  run: (patch: Patch | null, action: () => Promise<ActionState>, ok?: boolean) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [servings, setServings] = useState(entry.servings);
  const [meal, setMeal] = useState<Meal>(entry.meal);

  const onOpenChange = (next: boolean) => {
    if (next) {
      setServings(entry.servings);
      setMeal(entry.meal);
    }
    setOpen(next);
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} trigger={children} title={entry.name} description={entry.serving ?? undefined}>
      <div className="space-y-5 pb-2">
        <Stepper label="Porciones" value={servings} onChange={setServings} step={0.5} min={0.5} max={50} unit={`× ${entry.serving ?? "porción"}`} size="lg" />
        <p className="text-center text-sm text-muted-foreground tabular-nums">
          {Math.round(entry.kcal * servings)} kcal · P {formatOne(entry.protein * servings)} g · C {formatOne(entry.carbs * servings)} g · G {formatOne(entry.fat * servings)} g
        </p>
        <div className="flex flex-wrap gap-2">
          {MEALS.map((m) => (
            <Chip key={m.value} selected={meal === m.value} onClick={() => setMeal(m.value)} className="h-9 px-3">
              {m.emoji} {m.label}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            className="h-12 rounded-2xl text-danger hover:bg-danger-soft hover:text-danger"
            onClick={() => {
              setOpen(false);
              run({ kind: "remove", id: entry.id }, () => deleteMealEntry(entry.id));
            }}
          >
            <Trash2Icon /> Quitar
          </Button>
          <Button
            className="h-12 rounded-2xl"
            onClick={() => {
              setOpen(false);
              run({ kind: "update", id: entry.id, servings, meal }, () => updateMealEntry(entry.id, { servings, meal }));
            }}
          >
            <CheckIcon /> Guardar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
