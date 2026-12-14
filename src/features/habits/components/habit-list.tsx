"use client";

import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BarChart3Icon,
  CheckIcon,
  ChevronDownIcon,
  FlameIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  StickyNoteIcon,
  Undo2Icon,
} from "lucide-react";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Chip } from "@/components/life/chip";
import { ProgressRing } from "@/components/life/progress-ring";
import { Stepper } from "@/components/life/stepper";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/actions";
import { formatAmount, readableOn } from "@/lib/life/days";
import { cn } from "@/lib/utils";

import {
  addHabitLog,
  archiveHabit,
  moveHabit,
  saveHabitNote,
  setHabitSkipped,
  setHabitValue,
  undoHabitLog,
} from "../actions";
import { TIME_OF_DAY, isCheck, isDone, progressOf, type Habit } from "../model";
import { QUICK_NOTES } from "../templates";

export interface HabitItem {
  habit: Habit;
  total: number;
  note: string | null;
  skipped: boolean;
  streak: number;
  scheduled: boolean;
}

type Patch = { id: string; total?: number; skipped?: boolean; note?: string | null };

function vibrate() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(12);
}

export function HabitList({ items, day, isToday }: { items: HabitItem[]; day: string; isToday: boolean }) {
  const [state, apply] = useOptimistic(items, (current, patch: Patch) =>
    current.map((item) => (item.habit.id === patch.id ? { ...item, ...patch } : item)),
  );
  const [showOther, setShowOther] = useState(false);

  const run = (patch: Patch, action: () => Promise<ActionState>, celebrate?: string) => {
    vibrate();
    startTransition(async () => {
      apply(patch);
      const result = await action();
      if (result.status === "error") toast.error(result.message);
      else if (celebrate) toast.success(celebrate);
    });
  };

  const scheduled = state.filter((i) => i.scheduled);
  const other = state.filter((i) => !i.scheduled);
  const order = [TIME_OF_DAY[3]!, ...TIME_OF_DAY.slice(0, 3)];
  const groups = order.map((t) => ({ ...t, items: scheduled.filter((i) => i.habit.time_of_day === t.value) })).filter(
    (g) => g.items.length > 0,
  );

  const card = (item: HabitItem) => <HabitCard key={item.habit.id} item={item} day={day} isToday={isToday} run={run} />;

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.value} className="space-y-2.5" aria-label={group.label}>
          {groups.length > 1 && (
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">
              {group.emoji} {group.label}
            </h2>
          )}
          <ul className="space-y-2.5">{group.items.map((item) => <li key={item.habit.id}>{card(item)}</li>)}</ul>
        </section>
      ))}

      {other.length > 0 && (
        <section className="space-y-2.5">
          <button
            type="button"
            onClick={() => setShowOther((v) => !v)}
            aria-expanded={showOther}
            className="flex w-full items-center justify-between rounded-2xl px-1 py-2 text-sm font-semibold text-muted-foreground"
          >
            No toca {isToday ? "hoy" : "este día"} ({other.length})
            <ChevronDownIcon className={cn("size-4 transition-transform", showOther && "rotate-180")} />
          </button>
          {showOther && <ul className="space-y-2.5 opacity-80">{other.map((item) => <li key={item.habit.id}>{card(item)}</li>)}</ul>}
        </section>
      )}
    </div>
  );
}

type Run = (patch: Patch, action: () => Promise<ActionState>, celebrate?: string) => void;

function HabitCard({ item, day, isToday, run }: { item: HabitItem; day: string; isToday: boolean; run: Run }) {
  const { habit, total, skipped, note, streak } = item;
  const check = isCheck(habit);
  const done = isDone(habit, total);
  const over = habit.goal === "at_most" && total > habit.target;
  const progress = progressOf(habit, total);
  const ringColor = over ? "var(--status-critical)" : habit.color;

  const add = (amount: number) => {
    const next = Math.round((total + amount) * 100) / 100;
    const reaches = habit.goal === "at_least" && total < habit.target && next >= habit.target;
    const exceeds = habit.goal === "at_most" && total <= habit.target && next > habit.target;
    run({ id: habit.id, total: next }, () => addHabitLog(habit.id, day, amount), reaches ? `${habit.emoji} ¡${habit.name}: meta cumplida!` : undefined);
    if (exceeds) toast.warning(`${habit.emoji} Pasaste tu máximo de ${formatAmount(habit.target, habit.unit)}`);
  };

  const toggle = () =>
    done
      ? run({ id: habit.id, total: 0 }, () => setHabitValue(habit.id, day, 0))
      : run({ id: habit.id, total: 1 }, () => setHabitValue(habit.id, day, 1), streak + 1 >= 3 ? `🔥 ¡${streak + 1} días seguidos!` : `${habit.emoji} ¡Hecho!`);

  return (
    <article
      className={cn(
        "rounded-3xl border bg-card p-4 transition-colors",
        skipped && "opacity-60",
        done && !over && habit.goal === "at_least" && "border-transparent",
      )}
      style={
        done && !over && habit.goal === "at_least"
          ? { backgroundColor: `color-mix(in oklab, ${habit.color} 12%, var(--card))` }
          : undefined
      }
    >
      <div className="flex items-center gap-3">
        <ProgressRing value={check ? (done ? 1 : 0) : progress} color={ringColor} size={54} stroke={5} label={`${habit.name}: progreso`}>
          <span className="text-2xl leading-none" aria-hidden>
            {habit.emoji}
          </span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold">{habit.name}</h3>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums">
            {skipped ? (
              <span>Saltado</span>
            ) : check ? (
              <span>{done ? "Hecho" : "Pendiente"}</span>
            ) : (
              <span className={cn(over && "font-semibold text-danger")}>
                {formatAmount(total, habit.unit)} / {habit.goal === "at_most" ? "máx. " : ""}
                {formatAmount(habit.target, habit.unit)}
              </span>
            )}
            {streak > 0 && (
              <span className="inline-flex items-center gap-0.5 text-orange-500">
                <FlameIcon className="size-3.5" aria-hidden />
                {streak}
              </span>
            )}
          </p>
        </div>
        <HabitDaySheet item={item} day={day} isToday={isToday} run={run}>
          <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Más opciones de ${habit.name}`}>
            <MoreHorizontalIcon className="size-5" />
          </Button>
        </HabitDaySheet>
      </div>

      {!skipped &&
        (check ? (
          <button
            type="button"
            onClick={toggle}
            aria-pressed={done}
            className={cn(
              "mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold transition active:scale-[0.98]",
              done && "bg-background/70 text-foreground",
            )}
            style={done ? undefined : { backgroundColor: habit.color, color: readableOn(habit.color) }}
          >
            {done ? (
              <>
                <CheckIcon className="size-5" /> Hecho · tocar para desmarcar
              </>
            ) : (
              "Marcar como hecho"
            )}
          </button>
        ) : (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => run({ id: habit.id, total: Math.max(0, total - (habit.steps[0] ?? 1)) }, () => undoHabitLog(habit.id, day))}
              disabled={total <= 0}
              aria-label="Deshacer el último"
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted transition active:scale-95 disabled:opacity-40"
            >
              <Undo2Icon className="size-5" />
            </button>
            {habit.steps.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => add(step)}
                className="h-12 min-w-0 flex-1 rounded-2xl text-base font-semibold transition active:scale-95"
                style={{
                  backgroundColor: `color-mix(in oklab, ${habit.color} 16%, transparent)`,
                  color: `color-mix(in oklab, ${habit.color} 72%, var(--foreground))`,
                }}
              >
                +{formatAmount(step, habit.unit)}
              </button>
            ))}
          </div>
        ))}

      {note && (
        <p className="mt-2.5 flex items-start gap-1.5 text-sm text-muted-foreground">
          <StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {note}
        </p>
      )}
    </article>
  );
}

function HabitDaySheet({
  item,
  day,
  isToday,
  run,
  children,
}: {
  item: HabitItem;
  day: string;
  isToday: boolean;
  run: Run;
  children: React.ReactNode;
}) {
  const { habit, total, skipped } = item;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(total);
  const [note, setNote] = useState(item.note ?? "");
  const check = isCheck(habit);

  const onOpenChange = (next: boolean) => {
    if (next) {
      setValue(total);
      setNote(item.note ?? "");
    }
    setOpen(next);
  };

  const saveValue = () => {
    run({ id: habit.id, total: value }, () => setHabitValue(habit.id, day, value));
    setOpen(false);
  };
  const saveNote = (text: string) => {
    run({ id: habit.id, note: text.trim() || null }, () => saveHabitNote(habit.id, day, text));
    setOpen(false);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      trigger={children}
      title={`${habit.emoji} ${habit.name}`}
      description={isToday ? "Hoy" : "Día seleccionado"}
    >
      <div className="space-y-6 pb-2">
        {!check && (
          <section className="space-y-3">
            <h3 className="text-sm font-medium">Valor exacto del día</h3>
            <Stepper
              label="Valor del día"
              value={value}
              onChange={setValue}
              step={habit.steps[0] ?? 1}
              unit={habit.unit ?? undefined}
              size="lg"
            />
            <Button onClick={saveValue} className="h-12 w-full rounded-2xl text-base">
              <CheckIcon /> Guardar {formatAmount(value, habit.unit)}
            </Button>
          </section>
        )}

        <section className="space-y-3">
          <h3 className="text-sm font-medium">Nota del día</h3>
          <div className="flex flex-wrap gap-2">
            {QUICK_NOTES.map((q) => (
              <Chip key={q} className="h-9 px-3" onClick={() => saveNote(note ? `${note} · ${q}` : q)}>
                {q}
              </Chip>
            ))}
          </div>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Opcional: cómo te fue…"
            className="text-base md:text-base"
          />
          <Button variant="outline" onClick={() => saveNote(note)} className="h-11 w-full rounded-2xl">
            Guardar nota
          </Button>
        </section>

        <label className="flex items-center justify-between gap-4 rounded-2xl border p-4">
          <span>
            <span className="block text-base font-medium">Saltar este día</span>
            <span className="block text-sm text-muted-foreground">Descanso, viaje o enfermedad: no rompe tu racha.</span>
          </span>
          <Switch
            checked={skipped}
            onCheckedChange={(checked) => run({ id: habit.id, skipped: checked }, () => setHabitSkipped(habit.id, day, checked))}
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="secondary" className="h-12 rounded-2xl">
            <Link href={`/habitos/${habit.id}`}>
              <BarChart3Icon /> Estadísticas
            </Link>
          </Button>
          <Button
            variant="secondary"
            className="h-12 rounded-2xl"
            onClick={() => {
              setOpen(false);
              run({ id: habit.id }, () => archiveHabit(habit.id, true));
            }}
          >
            <ArchiveIcon /> Archivar
          </Button>
          <Button variant="ghost" className="h-11 rounded-2xl" onClick={() => run({ id: habit.id }, () => moveHabit(habit.id, -1))}>
            <ArrowUpIcon /> Subir
          </Button>
          <Button variant="ghost" className="h-11 rounded-2xl" onClick={() => run({ id: habit.id }, () => moveHabit(habit.id, 1))}>
            <ArrowDownIcon /> Bajar
          </Button>
        </div>
        {total > 0 && !check && (
          <Button
            variant="ghost"
            className="h-11 w-full text-danger hover:bg-danger-soft hover:text-danger"
            onClick={() => {
              run({ id: habit.id, total: 0 }, () => setHabitValue(habit.id, day, 0));
              setOpen(false);
            }}
          >
            <RotateCcwIcon /> Reiniciar el día a 0
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
