"use client";

import { Loader2Icon, PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/life/bottom-sheet";
import { Button } from "@/components/ui/button";
import { describeDays, readableOn } from "@/lib/life/days";

import { createEmptyRoutine, createRoutineFromTemplate } from "../actions";
import { ROUTINE_TEMPLATES } from "../library";

export function NewRoutineSheet({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (key: string, action: () => Promise<{ status: string; message?: string } | undefined>) => {
    setBusy(key);
    start(async () => {
      const result = await action();
      setBusy(null);
      if (result?.status === "success") {
        toast.success(result.message);
        setOpen(false);
      } else if (result?.status === "error") toast.error(result.message);
    });
  };

  return (
    <BottomSheet open={open} onOpenChange={setOpen} trigger={trigger} title="Nueva rutina" description="Elige un plan listo o arma el tuyo.">
      <div className="space-y-3 pb-2">
        {ROUTINE_TEMPLATES.map((t) => (
          <button
            key={t.key}
            type="button"
            disabled={pending}
            onClick={() => run(t.key, () => createRoutineFromTemplate(t.key))}
            className="w-full space-y-2 rounded-2xl border bg-card p-4 text-left transition active:scale-[0.99] disabled:opacity-60"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-base font-semibold">{t.label}</span>
              {busy === t.key && <Loader2Icon className="size-4 animate-spin" />}
            </span>
            <span className="block text-sm text-muted-foreground">{t.description}</span>
            <span className="flex flex-wrap gap-1.5">
              {t.routines.map((r) => (
                <span key={r.name} className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: r.color, color: readableOn(r.color) }}>
                  {r.name} · {describeDays(r.days)}
                </span>
              ))}
            </span>
          </button>
        ))}
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => run("empty", createEmptyRoutine)}
          className="h-14 w-full rounded-2xl border-dashed text-base"
        >
          {busy === "empty" ? <Loader2Icon className="animate-spin" /> : <PlusIcon />} Rutina vacía (la armo yo)
        </Button>
      </div>
    </BottomSheet>
  );
}
