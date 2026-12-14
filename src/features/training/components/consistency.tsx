import { FlameIcon } from "lucide-react";

import { addDays, weekdayMondayFirst, type ISODate } from "@/lib/finance/dates";
import { cn } from "@/lib/utils";

import { muscleEmoji, muscleLabel } from "../library";

const WEEKS = 12;

function level(sets: number) {
  if (sets <= 0) return 0;
  if (sets < 10) return 1;
  if (sets < 18) return 2;
  return 3;
}

const SHADE = ["bg-muted", "bg-status-good/35", "bg-status-good/65", "bg-status-good"];

/** Constancia de las últimas 12 semanas + series por músculo de esta semana. */
export function Consistency({
  today,
  heat,
  streak,
  weekMuscles,
}: {
  today: ISODate;
  heat: Record<string, number>;
  streak: number;
  weekMuscles: { muscle: string; sets: number }[];
}) {
  const weekStart = addDays(today, -weekdayMondayFirst(today));
  const first = addDays(weekStart, -(WEEKS - 1) * 7);
  const columns = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  const total = Object.entries(heat).filter(([day]) => day >= first).length;
  const max = Math.max(1, ...weekMuscles.map((m) => m.sets));

  return (
    <section className="space-y-4 rounded-3xl border bg-card p-4" aria-label="Constancia">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Constancia</h2>
        <p className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
          {streak > 0 && <FlameIcon className="size-4 text-orange-500" aria-hidden />}
          {streak > 0 ? `${streak} ${streak === 1 ? "entreno seguido" : "entrenos seguidos"}` : `${total} entrenos en 12 semanas`}
        </p>
      </div>

      <div className="flex gap-1" role="img" aria-label={`${total} días entrenados en las últimas ${WEEKS} semanas`}>
        {columns.map((week, w) => (
          <div key={w} className="flex flex-1 flex-col gap-1">
            {week.map((d) => (
              <span
                key={d}
                className={cn("aspect-square w-full rounded-[5px]", d > today ? "opacity-0" : SHADE[level(heat[d] ?? 0)], d === today && "ring-2 ring-primary")}
                title={`${d}: ${heat[d] ?? 0} series`}
              />
            ))}
          </div>
        ))}
      </div>

      {weekMuscles.length > 0 && (
        <div className="space-y-2.5 border-t pt-3">
          <p className="text-sm font-medium text-muted-foreground">Series por músculo esta semana</p>
          <ul className="space-y-2">
            {weekMuscles.map((m) => (
              <li key={m.muscle} className="flex items-center gap-3">
                <span className="w-24 shrink-0 truncate text-sm">
                  <span aria-hidden>{muscleEmoji(m.muscle)}</span> {muscleLabel(m.muscle)}
                </span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(m.sets / max) * 100}%` }} />
                </span>
                <span className="w-6 text-right text-sm font-semibold tabular-nums">{m.sets}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
