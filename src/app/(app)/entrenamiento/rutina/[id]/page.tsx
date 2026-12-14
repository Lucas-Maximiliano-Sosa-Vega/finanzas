import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { RoutineEditor } from "@/features/training/components/routine-editor";
import { getRoutine } from "@/features/training/queries";

export const metadata: Metadata = { title: "Rutina" };

export default async function RoutinePage({ params }: PageProps<"/entrenamiento/rutina/[id]">) {
  const { id } = await params;
  const data = await getRoutine(id);
  if (!data) notFound();

  return (
    <div className="space-y-4">
      <Button variant="ghost" asChild className="-ml-3 h-11 text-base">
        <Link href="/entrenamiento">
          <ChevronLeftIcon className="size-5" /> Entrenamiento
        </Link>
      </Button>
      <RoutineEditor routine={data.routine} exercises={data.exercises} />
    </div>
  );
}
