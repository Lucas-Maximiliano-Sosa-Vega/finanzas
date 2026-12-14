"use client";

import { CheckIcon, Loader2Icon, WandSparklesIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { formatQty } from "@/lib/life/days";

import { saveNutritionGoals } from "../actions";
import { ACTIVITIES, OBJECTIVES, suggestGoals, type Activity, type Objective } from "../foods";

interface Goals {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export function GoalsSheet({ trigger, goals, lastWeight }: { trigger: React.ReactNode; goals: Goals; lastWeight: number | null }) {
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState(lastWeight ?? 70);
  const [objective, setObjective] = useState<Objective>("maintain");
  const [activity, setActivity] = useState<Activity>("medium");
  const [values, setValues] = useState<Goals>(goals);
  const [pending, start] = useTransition();

  const onOpenChange = (next: boolean) => {
    if (next) setValues(goals);
    setOpen(next);
  };

  const apply = (w = weight, o = objective, a = activity) => setValues(suggestGoals(w, o, a));
  const fromMacros = values.protein_g * 4 + values.carbs_g * 4 + values.fat_g * 9;

  const save = () =>
    start(async () => {
      const result = await saveNutritionGoals(values);
      if (result.status === "success") {
        toast.success(result.message);
        setOpen(false);
      } else toast.error(result.message);
    });

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} trigger={trigger} title="Mis metas" description="Calcúlalas con 3 toques y ajusta si quieres.">
      <div className="space-y-6 pb-2">
        <section className="space-y-3 rounded-3xl border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <WandSparklesIcon className="size-4 text-primary" /> Calculadora
          </h3>
          <Stepper
            label="Tu peso"
            value={weight}
            onChange={(w) => {
              setWeight(w);
              apply(w);
            }}
            step={0.5}
            min={30}
            max={250}
            unit="kg"
          />
          <div className="grid grid-cols-3 gap-2">
            {OBJECTIVES.map((o) => (
              <Chip
                key={o.value}
                selected={objective === o.value}
                onClick={() => {
                  setObjective(o.value);
                  apply(weight, o.value);
                }}
                className="h-11 rounded-2xl px-2"
              >
                {o.emoji} {o.label}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {ACTIVITIES.map((a) => (
              <Chip
                key={a.value}
                selected={activity === a.value}
                onClick={() => {
                  setActivity(a.value);
                  apply(weight, objective, a.value);
                }}
                className="h-auto flex-col gap-0 rounded-2xl px-2 py-2"
              >
                <span>{a.label}</span>
                <span className="text-[0.65rem] font-normal opacity-80">{a.hint}</span>
              </Chip>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Es una estimación orientativa. Si tienes una condición de salud o quieres un plan a medida, consulta con un nutricionista.
          </p>
        </section>

        <section className="space-y-3">
          <Stepper label="Calorías" value={values.kcal} onChange={(v) => setValues((g) => ({ ...g, kcal: v }))} step={50} min={800} max={8000} unit="kcal por día" size="lg" />
          <Stepper label="Proteína" value={values.protein_g} onChange={(v) => setValues((g) => ({ ...g, protein_g: v }))} step={5} max={600} unit="g proteína" />
          <Stepper label="Carbohidratos" value={values.carbs_g} onChange={(v) => setValues((g) => ({ ...g, carbs_g: v }))} step={5} max={1500} unit="g carbohidratos" />
          <Stepper label="Grasas" value={values.fat_g} onChange={(v) => setValues((g) => ({ ...g, fat_g: v }))} step={5} max={400} unit="g grasas" />
          <p className="text-center text-xs text-muted-foreground">Tus macros suman ≈ {formatQty(fromMacros)} kcal</p>
        </section>

        <Button onClick={save} disabled={pending} className="h-13 w-full rounded-2xl text-base">
          {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Guardar metas
        </Button>
      </div>
    </BottomSheet>
  );
}
