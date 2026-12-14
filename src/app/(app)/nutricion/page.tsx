import { TargetIcon } from "lucide-react";
import type { Metadata } from "next";

import { DayStrip } from "@/components/life/day-strip";
import { Button } from "@/components/ui/button";
import { GoalsSheet } from "@/features/nutrition/components/goals-sheet";
import { NutritionDay } from "@/features/nutrition/components/nutrition-day";
import { mealForHour } from "@/features/nutrition/foods";
import { getCaloriesByDay, getNutritionData } from "@/features/nutrition/queries";
import { getProfile } from "@/features/settings/queries";
import { addDays, todayIn } from "@/lib/finance/dates";
import { formatLongDate } from "@/lib/format";
import { resolveDay } from "@/lib/life/days";

export const metadata: Metadata = { title: "Nutrición" };

function hourIn(timeZone: string) {
  try {
    return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone }).format(new Date()));
  } catch {
    return new Date().getHours();
  }
}

export default async function NutritionPage({ searchParams }: PageProps<"/nutricion">) {
  const [{ dia }, profile] = await Promise.all([searchParams, getProfile()]);
  const today = todayIn(profile.timezone);
  const day = resolveDay(dia, today);
  const [data, kcalByDay] = await Promise.all([getNutritionData(day), getCaloriesByDay(today)]);
  const goals = data.effectiveGoals;

  const strip: Record<string, number> = {};
  for (const [d, kcal] of Object.entries(kcalByDay)) strip[d] = Math.min(kcal / goals.kcal, 1);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Nutrición</h1>
          <p className="text-base text-muted-foreground first-letter:uppercase">{day === today ? "Hoy" : formatLongDate(day)}</p>
        </div>
        <GoalsSheet
          goals={goals}
          lastWeight={data.lastWeight}
          trigger={
            <Button variant={data.goals ? "outline" : "default"} className="h-11 rounded-full px-4 text-base">
              <TargetIcon /> {data.goals ? "Metas" : "Calcular metas"}
            </Button>
          }
        />
      </header>

      <DayStrip basePath="/nutricion" selected={day} today={today} progress={strip} />

      <NutritionDay
        key={day}
        day={day}
        yesterdayDay={addDays(day, -1)}
        isToday={day === today}
        defaultMeal={mealForHour(hourIn(profile.timezone))}
        entries={data.entries}
        yesterday={data.yesterday}
        goals={goals}
        frequent={data.frequent}
        foods={data.foods}
        water={data.water}
      />
    </div>
  );
}
