"use client";

import { CheckIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DAY_PRESETS, WEEKDAY_LETTER, WEEKDAY_NAME, formatAmount, formatQty } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import { createHabitFromTemplate, saveHabit } from "../actions";
import { TIME_OF_DAY, type Habit } from "../model";
import { HABIT_COLORS, HABIT_EMOJIS, HABIT_TEMPLATES, HABIT_UNITS, unitInfo, type HabitInputShape } from "../templates";

interface HabitFormSheetProps {
  trigger: React.ReactNode;
  /** Si viene, se edita; si no, se crea (primero se muestran plantillas). */
  habit?: Habit;
  /** Nombres de hábitos que ya tienes (para no repetir plantillas). */
  existingNames?: string[];
}

export function HabitFormSheet({ trigger, habit, existingNames = [] }: HabitFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"templates" | "form">(habit ? "form" : "templates");

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setMode(habit ? "form" : "templates");
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      title={habit ? "Editar hábito" : mode === "templates" ? "Nuevo hábito" : "Hábito personalizado"}
      description={habit ? undefined : mode === "templates" ? "Elige uno y listo, o crea el tuyo." : undefined}
    >
      {open &&
        (mode === "templates" ? (
          <TemplatePicker existingNames={existingNames} onCustom={() => setMode("form")} onDone={() => setOpen(false)} />
        ) : (
          <HabitForm habit={habit} onDone={() => setOpen(false)} />
        ))}
    </BottomSheet>
  );
}

function TemplatePicker({
  existingNames,
  onCustom,
  onDone,
}: {
  existingNames: string[];
  onCustom: () => void;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<number | null>(null);
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));

  const create = (index: number) => {
    setBusy(index);
    startTransition(async () => {
      const result = await createHabitFromTemplate(index);
      setBusy(null);
      if (result.status === "success") {
        toast.success(result.message);
        onDone();
      } else toast.error(result.message);
    });
  };

  return (
    <div className="space-y-4 pb-2">
      <Button onClick={onCustom} variant="outline" className="h-14 w-full justify-start gap-3 rounded-2xl px-4 text-base">
        <SparklesIcon className="size-5 text-primary" />
        Crear uno personalizado
      </Button>
      <ul className="grid grid-cols-2 gap-2.5">
        {HABIT_TEMPLATES.map((t, index) => {
          const exists = taken.has(t.name.toLowerCase());
          return (
            <li key={t.name}>
              <button
                type="button"
                disabled={pending || exists}
                onClick={() => create(index)}
                className="flex h-full min-h-20 w-full flex-col items-start gap-1 rounded-2xl border bg-card p-3 text-left transition active:scale-[0.98] disabled:opacity-50"
                style={{ borderColor: `color-mix(in oklab, ${t.color} 35%, var(--border))` }}
              >
                <span className="flex w-full items-center justify-between text-2xl">
                  {t.emoji}
                  {busy === index && <Loader2Icon className="size-4 animate-spin text-muted-foreground" />}
                  {exists && <CheckIcon className="size-4 text-status-good" aria-label="Ya lo tienes" />}
                </span>
                <span className="text-sm leading-tight font-semibold">{t.name}</span>
                <span className="text-xs text-muted-foreground">
                  {t.unit ? `${t.goal === "at_most" ? "Máx." : "Meta"} ${formatAmount(t.target, t.unit)}` : "Marcar hecho"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HabitForm({ habit, onDone }: { habit?: Habit; onDone: () => void }) {
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<HabitInputShape>(
    habit
      ? {
          name: habit.name,
          emoji: habit.emoji,
          color: habit.color,
          unit: habit.unit,
          target: habit.target,
          steps: habit.steps,
          goal: habit.goal,
          days: habit.days,
          time_of_day: habit.time_of_day,
        }
      : {
          name: "",
          emoji: "✅",
          color: HABIT_COLORS[0]!,
          unit: null,
          target: 1,
          steps: [1],
          goal: "at_least",
          days: [0, 1, 2, 3, 4, 5, 6],
          time_of_day: "any",
        },
  );
  const set = <K extends keyof HabitInputShape>(key: K, value: HabitInputShape[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const isCheck = values.unit === null;
  const info = unitInfo(values.unit);
  const suggestions = [...new Set([...(info?.suggestions ?? [1]), ...values.steps])].sort((a, b) => a - b);

  const chooseUnit = (unit: string | null) => {
    const next = unitInfo(unit);
    setValues((v) => ({
      ...v,
      unit,
      target: unit === null ? 1 : (next?.defaultTarget ?? 1),
      steps: unit === null ? [1] : (next?.suggestions.slice(0, 2) ?? [1]),
    }));
  };

  const toggleStep = (step: number) => {
    const has = values.steps.includes(step);
    if (has && values.steps.length === 1) return;
    if (!has && values.steps.length >= 3) {
      toast.info("Máximo 3 botones rápidos");
      return;
    }
    set("steps", has ? values.steps.filter((s) => s !== step) : [...values.steps, step].sort((a, b) => a - b));
  };

  const toggleDay = (day: number) =>
    set("days", values.days.includes(day) ? values.days.filter((d) => d !== day) : [...values.days, day].sort());

  const submit = () => {
    if (!values.name.trim()) {
      toast.error("Ponle un nombre a tu hábito");
      return;
    }
    if (values.days.length === 0) {
      toast.error("Elige al menos un día");
      return;
    }
    startTransition(async () => {
      const result = await saveHabit(values, habit?.id);
      if (result.status === "success") {
        toast.success(result.message);
        onDone();
      } else toast.error(result.message);
    });
  };

  return (
    <div className="space-y-6 pb-2">
      <section className="space-y-2">
        <label htmlFor="habit-name" className="text-sm font-medium">
          Nombre
        </label>
        <div className="flex items-center gap-2">
          <span
            className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl"
            style={{ backgroundColor: `color-mix(in oklab, ${values.color} 18%, transparent)` }}
            aria-hidden
          >
            {values.emoji}
          </span>
          <Input
            id="habit-name"
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            maxLength={60}
            placeholder="Ej: Estirar 10 minutos"
            className="h-12 text-base md:text-base"
          />
        </div>
      </section>

      <Section title="Ícono">
        <div className="grid grid-cols-8 gap-1.5">
          {HABIT_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => set("emoji", emoji)}
              aria-pressed={values.emoji === emoji}
              className={cn(
                "flex aspect-square items-center justify-center rounded-xl text-xl transition active:scale-90",
                values.emoji === emoji ? "bg-primary/15 ring-2 ring-primary" : "hover:bg-muted",
              )}
            >
              {emoji}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Color">
        <div className="flex flex-wrap gap-2">
          {HABIT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => set("color", color)}
              aria-label={`Color ${color}`}
              aria-pressed={values.color === color}
              className={cn(
                "size-9 rounded-full transition active:scale-90",
                values.color === color && "ring-3 ring-foreground/70 ring-offset-2 ring-offset-popover",
              )}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </Section>

      <Section title="¿Cómo lo registras?">
        <div className="grid grid-cols-2 gap-2">
          <Chip selected={isCheck} onClick={() => chooseUnit(null)} className="h-12 rounded-2xl">
            ✓ Marcar hecho
          </Chip>
          <Chip selected={!isCheck} onClick={() => isCheck && chooseUnit("veces")} className="h-12 rounded-2xl">
            # Por cantidad
          </Chip>
        </div>
      </Section>

      {!isCheck && (
        <>
          <Section title="Unidad">
            <div className="flex flex-wrap gap-2">
              {HABIT_UNITS.map(({ unit }) => (
                <Chip key={unit} selected={values.unit === unit} onClick={() => chooseUnit(unit)}>
                  {unit}
                </Chip>
              ))}
            </div>
          </Section>

          <Section title="Objetivo">
            <div className="grid grid-cols-2 gap-2">
              <Chip selected={values.goal === "at_least"} onClick={() => set("goal", "at_least")} className="h-12 rounded-2xl">
                🎯 Llegar a
              </Chip>
              <Chip selected={values.goal === "at_most"} onClick={() => set("goal", "at_most")} className="h-12 rounded-2xl">
                🛑 No pasar de
              </Chip>
            </div>
            <Stepper
              label="Meta diaria"
              value={values.target}
              onChange={(v) => set("target", v)}
              step={info?.targetStep ?? 1}
              min={info?.targetStep ?? 1}
              unit={`${values.unit ?? ""} por día`}
              format={(v) => (values.unit === "ml" && v >= 1000 ? `${formatQty(v / 1000)} L` : formatQty(v))}
              size="lg"
              className="pt-2"
            />
          </Section>

          <Section title="Botones rápidos" hint="Hasta 3. Cada toque suma esa cantidad.">
            <div className="flex flex-wrap gap-2">
              {suggestions.map((step) => (
                <Chip key={step} selected={values.steps.includes(step)} onClick={() => toggleStep(step)}>
                  +{formatAmount(step, values.unit)}
                </Chip>
              ))}
            </div>
          </Section>
        </>
      )}

      <Section title="Días">
        <div className="flex justify-between gap-1">
          {WEEKDAY_LETTER.map((letter, day) => (
            <button
              key={day}
              type="button"
              onClick={() => toggleDay(day)}
              aria-pressed={values.days.includes(day)}
              aria-label={WEEKDAY_NAME[day]}
              className={cn(
                "flex size-11 items-center justify-center rounded-full border text-sm font-semibold transition active:scale-90",
                values.days.includes(day) ? "border-primary bg-primary text-primary-foreground" : "bg-background",
              )}
            >
              {letter}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {DAY_PRESETS.map((preset) => (
            <Chip
              key={preset.label}
              className="h-8 px-3 text-xs"
              selected={values.days.join() === preset.days.join()}
              onClick={() => set("days", [...preset.days])}
            >
              {preset.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Momento del día">
        <div className="grid grid-cols-2 gap-2">
          {TIME_OF_DAY.map((t) => (
            <Chip key={t.value} selected={values.time_of_day === t.value} onClick={() => set("time_of_day", t.value)} className="h-11 rounded-2xl">
              {t.emoji} {t.label}
            </Chip>
          ))}
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-5 border-t bg-popover/95 px-5 pt-3 pb-1 backdrop-blur">
        <Button onClick={submit} disabled={pending} className="h-13 w-full rounded-2xl text-base">
          {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
          {habit ? "Guardar cambios" : "Crear hábito"}
        </Button>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
