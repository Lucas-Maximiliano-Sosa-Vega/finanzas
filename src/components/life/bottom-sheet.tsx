"use client";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/** Hoja que sube desde abajo: cómoda con el pulgar en el celular, centrada en pantallas grandes. */
export function BottomSheet({ open, onOpenChange, trigger, title, description, children, className }: BottomSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent
        side="bottom"
        className={cn(
          "mx-auto max-h-[90svh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-x p-0 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          className,
        )}
      >
        <div className="sticky top-0 z-10 bg-popover/95 px-5 pt-3 pb-3 backdrop-blur">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
          <SheetHeader className="p-0 pr-8">
            <SheetTitle className="text-xl font-semibold">{title}</SheetTitle>
            <SheetDescription className={description ? "text-sm" : "sr-only"}>{description ?? title}</SheetDescription>
          </SheetHeader>
        </div>
        <div className="px-5 pt-1">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
