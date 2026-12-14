"use client";

import { CheckIcon, ChevronLeftIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatOne } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { deleteFood } from "../actions";
import { FOOD_CATEGORIES, FOOD_LIBRARY, MEALS, type FoodItem, type Meal } from "../foods";
import type { SavedFood } from "../model";

export interface NewEntry extends FoodItem {
  meal: Meal;
  servings: number;
  save_food?: boolean;
}

interface FoodPickerProps {
  trigger: React.ReactNode;
  meal: Meal;
  frequent: (FoodItem & { servings: number })[];
  foods: SavedFood[];
  onAdd: (entry: NewEntry) => void;
}

type Tab = "frecuentes" | "biblioteca" | "mios" | "rapido";

const normalize = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function FoodPicker({ trigger, meal: initialMeal, frequent, foods, onAdd }: FoodPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(frequent.length > 0 ? "frecuentes" : "biblioteca");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [selected, setSelected] = useState<(FoodItem & { servings?: number }) | null>(null);
  const [meal, setMeal] = useState<Meal>(initialMeal);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setSelected(null);
      setQuery("");
      setMeal(initialMeal);
    }
  };

  const q = normalize(query.trim());
  const match = (f: FoodItem) => !q || normalize(f.name).includes(q);
  const lists: Record<Exclude<Tab, "rapido">, FoodItem[]> = {
    frecuentes: frequent.filter(match),
    biblioteca: FOOD_LIBRARY.filter((f) => match(f) && (!category || f.category === category)),
    mios: foods.filter(match),
  };

  const add = (entry: NewEntry) => {
    onAdd(entry);
    setOpen(false);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      title={selected ? selected.name : "Agregar comida"}
      description={selected ? selected.serving : "Toca un alimento para agregarlo."}
    >
      {selected ? (
        <ServingPanel
          food={selected}
          meal={meal}
          onMeal={setMeal}
          onBack={() => setSelected(null)}
          onConfirm={(servings) => add({ ...selected, meal, servings })}
        />
      ) : (
        <div className="space-y-4 pb-2">
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-muted p-1">
            {(
              [
                ["frecuentes", "Frecuentes"],
                ["biblioteca", "Biblioteca"],
                ["mios", "Míos"],
                ["rapido", "Rápido"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                aria-pressed={tab === value}
                className={cn("h-10 rounded-xl text-sm font-medium transition", tab === value ? "bg-background shadow-sm" : "text-muted-foreground")}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "rapido" ? (
            <QuickEntry meal={meal} onMeal={setMeal} onConfirm={add} />
          ) : (
            <>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar (opcional)"
                  className="h-12 rounded-2xl pl-11 text-base md:text-base"
                  aria-label="Buscar alimento"
                />
              </div>
              {tab === "biblioteca" && (
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
                  <Chip selected={category === null} onClick={() => setCategory(null)} className="h-9 px-3">
                    Todos
                  </Chip>
                  {FOOD_CATEGORIES.map((c) => (
                    <Chip key={c.value} selected={category === c.value} onClick={() => setCategory(c.value)} className="h-9 px-3">
                      {c.emoji} {c.label}
                    </Chip>
                  ))}
                </div>
              )}
              {lists[tab].length === 0 ? (
                <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {tab === "frecuentes"
                    ? "Aquí aparecerá lo que más comes."
                    : tab === "mios"
                      ? "Guarda alimentos desde “Rápido” para tenerlos a mano."
                      : "No encontré ese alimento. Usa “Rápido” para cargarlo."}
                </p>
              ) : (
                <ul className="divide-y overflow-hidden rounded-2xl border">
                  {lists[tab].map((food) => (
                    <li key={`${tab}-${food.name}`} className="flex items-center">
                      <button type="button" onClick={() => setSelected(food)} className="flex min-h-15 flex-1 items-center gap-3 px-4 py-2.5 text-left hover:bg-muted">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-medium">{food.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {food.serving} · P {formatOne(food.protein)} · C {formatOne(food.carbs)} · G {formatOne(food.fat)}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(food.kcal)} kcal</span>
                      </button>
                      {tab === "mios" && "id" in food && <DeleteFoodButton id={(food as SavedFood).id} name={food.name} />}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function DeleteFoodButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Borrar ${name}`}
      onClick={() =>
        start(async () => {
          const result = await deleteFood(id);
          if (result.status === "error") toast.error(result.message);
        })
      }
      className="flex size-12 shrink-0 items-center justify-center text-muted-foreground hover:text-danger"
    >
      <Trash2Icon className="size-4" />
    </button>
  );
}

function MealChips({ meal, onMeal }: { meal: Meal; onMeal: (m: Meal) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {MEALS.map((m) => (
        <Chip key={m.value} selected={meal === m.value} onClick={() => onMeal(m.value)} className="h-9 px-3">
          {m.emoji} {m.label}
        </Chip>
      ))}
    </div>
  );
}

function ServingPanel({
  food,
  meal,
  onMeal,
  onBack,
  onConfirm,
}: {
  food: FoodItem & { servings?: number };
  meal: Meal;
  onMeal: (m: Meal) => void;
  onBack: () => void;
  onConfirm: (servings: number) => void;
}) {
  const [servings, setServings] = useState(food.servings ?? 1);
  const t = (v: number) => Math.round(v * servings * 10) / 10;

  return (
    <div className="space-y-5 pb-2">
      <Button variant="ghost" onClick={onBack} className="-ml-2 h-10">
        <ChevronLeftIcon /> Volver
      </Button>
      <Stepper label="Porciones" value={servings} onChange={setServings} step={0.5} min={0.5} max={50} unit={`× ${food.serving}`} size="lg" />
      <div className="grid grid-cols-4 gap-2 text-center">
        <MacroBox label="kcal" value={Math.round(food.kcal * servings)} highlight />
        <MacroBox label="Prot." value={t(food.protein)} unit="g" />
        <MacroBox label="Carb." value={t(food.carbs)} unit="g" />
        <MacroBox label="Grasa" value={t(food.fat)} unit="g" />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-medium">¿En qué comida?</h3>
        <MealChips meal={meal} onMeal={onMeal} />
      </div>
      <Button onClick={() => onConfirm(servings)} className="h-13 w-full rounded-2xl text-base">
        <CheckIcon /> Agregar
      </Button>
    </div>
  );
}

function MacroBox({ label, value, unit, highlight }: { label: string; value: number; unit?: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl border px-1 py-2", highlight && "border-primary/40 bg-info-soft")}>
      <p className="text-lg font-semibold tabular-nums">
        {formatOne(value)}
        {unit && <span className="text-xs font-normal text-muted-foreground">{unit}</span>}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function QuickEntry({ meal, onMeal, onConfirm }: { meal: Meal; onMeal: (m: Meal) => void; onConfirm: (e: NewEntry) => void }) {
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState(400);
  const [protein, setProtein] = useState(20);
  const [carbs, setCarbs] = useState(40);
  const [fat, setFat] = useState(15);
  const [save, setSave] = useState(false);

  return (
    <div className="space-y-4">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={80}
        placeholder="Nombre (opcional): Almuerzo afuera"
        className="h-12 text-base md:text-base"
        aria-label="Nombre"
      />
      <Stepper label="Calorías" value={kcal} onChange={setKcal} step={50} max={5000} unit="kcal" size="lg" />
      <div className="space-y-2">
        <Stepper label="Proteína" value={protein} onChange={setProtein} step={5} max={500} unit="g proteína" />
        <Stepper label="Carbohidratos" value={carbs} onChange={setCarbs} step={5} max={1000} unit="g carbohidratos" />
        <Stepper label="Grasas" value={fat} onChange={setFat} step={5} max={500} unit="g grasas" />
      </div>
      <MealChips meal={meal} onMeal={onMeal} />
      <label className="flex items-center justify-between gap-3 rounded-2xl border p-3">
        <span className="text-sm">Guardar en “Míos” para la próxima</span>
        <Switch checked={save} onCheckedChange={setSave} />
      </label>
      <Button
        className="h-13 w-full rounded-2xl text-base"
        onClick={() =>
          onConfirm({
            name: name.trim() || "Comida rápida",
            serving: "1 porción",
            kcal,
            protein,
            carbs,
            fat,
            meal,
            servings: 1,
            save_food: save && name.trim().length > 0,
          })
        }
      >
        <CheckIcon /> Agregar {kcal} kcal
      </Button>
    </div>
  );
}
