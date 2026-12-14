import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WorkoutLogger } from "@/features/training/components/workout-logger";
import { getWorkoutSession } from "@/features/training/queries";

export const metadata: Metadata = { title: "Sesión de entrenamiento" };

export default async function WorkoutSessionPage({ params }: PageProps<"/entrenamiento/sesion/[id]">) {
  const { id } = await params;
  const session = await getWorkoutSession(id);
  if (!session) notFound();

  return <WorkoutLogger workout={session.workout} blocks={session.blocks} exercises={session.exercises} />;
}
