"use client";

import { AppleIcon, DumbbellIcon, ListChecksIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Secciones de la súper app (Finanzas es todo lo que no es de las otras). */
export const LIFE_SECTIONS = ["/habitos", "/entrenamiento", "/nutricion"] as const;

export const SECTIONS = [
  { href: "/", label: "Finanzas", icon: WalletIcon },
  { href: "/habitos", label: "Hábitos", icon: ListChecksIcon },
  { href: "/entrenamiento", label: "Entreno", icon: DumbbellIcon },
  { href: "/nutricion", label: "Nutrición", icon: AppleIcon },
] as const;

export const isLifePath = (pathname: string) => LIFE_SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`));

function isActive(href: string, pathname: string) {
  return href === "/" ? !isLifePath(pathname) : pathname === href || pathname.startsWith(`${href}/`);
}

/** Barra inferior en el celular: cambiar de sección con el pulgar. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {SECTIONS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors", active && "bg-primary/12")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Pestañas de sección en pantallas medianas y grandes (cabecera "Clásico"). */
export function SectionTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones" className={cn("items-center gap-1 rounded-full bg-muted p-1", className)}>
      {SECTIONS.map(({ href, label, icon: Icon }) => {
        const active = isActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-full px-3 text-sm transition-colors",
              active ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Muestra su contenido solo en la sección Finanzas (p. ej. "Nuevo movimiento"). */
export function FinanceOnly({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return isLifePath(pathname) ? null : <>{children}</>;
}
