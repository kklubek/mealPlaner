"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  History,
  LogOut,
  ShoppingCart,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { APP_VERSION } from "@/lib/changelog";
import { cn } from "@/lib/utils";
import { getUserInitials } from "@/lib/ui-theme";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  familyName: string;
  userName: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/plan", label: "Plan", mobileTitle: "Plan tygodnia", icon: CalendarDays },
  { href: "/dishes", label: "Potrawy", mobileTitle: "Książka kucharska", icon: BookOpen },
  { href: "/ideas", label: "Pomysły AI", mobileTitle: "Generator Pomysłów AI", icon: Sparkles },
  { href: "/shopping", label: "Zakupy", mobileTitle: "Lista zakupów", icon: ShoppingCart },
  { href: "/family", label: "Rodzina", mobileTitle: "Rodzina i ustawienia", icon: Users },
] as const;

export function AppShell({ familyName, userName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const initials = React.useMemo(() => getUserInitials(userName), [userName]);
  const activeNav = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const isWideView = pathname === "/plan" || pathname.startsWith("/plan/");

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--background)] md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--card)]/95">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-xs">
            <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display truncate text-base font-bold tracking-tight text-[var(--foreground)]">
              Planer Posiłków
            </p>
            <span className="mt-0.5 inline-flex max-w-full items-center truncate rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)]">
              {familyName}
            </span>
          </div>
        </div>

        <nav aria-label="Nawigacja główna" className="flex-1 space-y-1.5 p-3.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150",
                  isActive
                    ? "bg-[var(--accent)] font-semibold text-[var(--accent-foreground)] shadow-[inset_0_0_0_1px_rgba(21,128,61,0.14)]"
                    : "font-medium text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
                )}
              >
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 bottom-2 left-1 w-1 rounded-full bg-[var(--primary)]"
                  />
                ) : null}
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0 transition-colors",
                    isActive
                      ? "text-[var(--primary)]"
                      : "text-[var(--muted-foreground)] group-hover:text-[var(--foreground)]",
                  )}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200/80"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                {userName}
              </p>
              <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                {familyName}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            disabled={isLoggingOut}
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {isLoggingOut ? "Wylogowywanie..." : "Wyloguj się"}
          </Button>
          <div className="mt-3 flex items-center justify-center">
            <Link
              href="/changelog"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors",
                pathname === "/changelog"
                  ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
              )}
            >
              <History className="h-3 w-3" aria-hidden="true" />
              <span className="font-mono">v{APP_VERSION}</span>
              <span>·</span>
              <span>Historia zmian</span>
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)]/80 bg-[var(--card)]/90 px-4 py-2.5 backdrop-blur-md md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-xs">
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display truncate text-base font-bold leading-tight text-[var(--foreground)]">
              {pathname === "/changelog"
                ? "Historia zmian"
                : activeNav?.mobileTitle ?? "Planer Posiłków"}
            </p>
            <p className="truncate text-[11px] font-medium text-[var(--muted-foreground)]">
              {familyName}
            </p>
          </div>
        </div>

        <Link
          href="/family"
          aria-label={`Profil użytkownika ${userName}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200/80 transition-transform active:scale-95"
        >
          {initials}
        </Link>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-24 md:pb-10">
        <div
          className={cn(
            "mx-auto w-full px-4 py-5 sm:px-6 sm:py-7",
            isWideView ? "max-w-[1440px]" : "max-w-6xl",
          )}
        >
          {children}
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Dolna nawigacja"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border)]/80 bg-[var(--card)]/92 shadow-[0_-4px_20px_rgba(28,25,23,0.05)] backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5 px-1 pt-1.5 pb-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] transition-all duration-150 active:scale-95",
                  isActive
                    ? "font-semibold text-[var(--primary)]"
                    : "font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full px-3.5 py-1 transition-colors",
                    isActive ? "bg-[var(--accent)] text-[var(--primary)]" : "bg-transparent",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="max-w-full truncate px-1">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
