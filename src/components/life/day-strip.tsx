"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { addDays, parseISODate, weekdayMondayFirst, type ISODate } from "@/lib/finance/dates";
import { WEEKDAY_SHORT } from "@/lib/life/days";
import { cn } from "@/lib/utils";

interface DayStripProps {
  basePath: string;
  selected: ISODate;
  today: ISODate;
  /** Cuántos días hacia atrás mostrar. */
  span?: number;
  /** Marca de avance por día (0…1), p. ej. hábitos cumplidos. */
  progress?: Record<ISODate, number>;
}

/** Tira de días deslizable: tocar un día muestra ese día. Hoy queda a la derecha. */
export function DayStrip({ basePath, selected, today, span = 14, progress }: DayStripProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [selected]);

  const days: ISODate[] = [];
  for (let i = span - 1; i >= 0; i--) days.push(addDays(today, -i));
  if (!days.includes(selected)) days.unshift(selected);

  return (
    <nav aria-label="Elegir día" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ol className="flex snap-x gap-2 pb-1">
        {days.map((day) => {
          const active = day === selected;
          const isToday = day === today;
          const p = progress?.[day];
          return (
            <li key={day} className="snap-center">
              <Link
                ref={active ? ref : undefined}
                href={isToday ? basePath : `${basePath}?dia=${day}`}
                scroll={false}
                aria-current={active ? "date" : undefined}
                className={cn(
                  "flex h-[4.5rem] w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border text-center transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                )}
              >
                <span className={cn("text-[0.7rem] uppercase", active ? "opacity-90" : "text-muted-foreground")}>
                  {isToday ? "hoy" : WEEKDAY_SHORT[weekdayMondayFirst(day)]}
                </span>
                <span className="text-lg leading-none font-semibold tabular-nums">{parseISODate(day).day}</span>
                <span
                  className={cn(
                    "mt-0.5 size-1.5 rounded-full",
                    p === undefined ? "bg-transparent" : p >= 1 ? "bg-status-good" : p > 0 ? "bg-status-warning" : "bg-muted-foreground/30",
                    active && p !== undefined && "ring-2 ring-primary-foreground/60",
                  )}
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
