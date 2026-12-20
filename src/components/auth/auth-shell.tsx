import * as React from "react";
import { CalendarDays, ShoppingCart, Sparkles, UtensilsCrossed } from "lucide-react";

interface AuthShellProps {
  children: React.ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: CalendarDays,
    title: "Wspólny kalendarz na cały tydzień",
    description:
      "Planuj śniadania, zupy i obiady z obsługą gotowania na 2 dni i automatycznym przeliczaniem porcji na liście zakupów.",
  },
  {
    icon: Sparkles,
    title: "Asystent kulinarny AI",
    description:
      "Generuj pomysły ze składników w lodówce, dopasowuj smaki Rodziny i układaj plan jednym kliknięciem.",
  },
  {
    icon: ShoppingCart,
    title: "Tryb Sklepu z synchronizacją",
    description:
      "Automatyczna lista zakupów pogrupowana po działach z odhaczaniem na żywo na każdym telefonie.",
  },
] as const;

export function AuthShell({ children }: AuthShellProps) {
  return (
    <main className="relative min-h-dvh bg-[radial-gradient(ellipse_at_top,_#ecfdf5_0%,_#faf8f4_55%,_#f4efe6_100%)] px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-12">
        <section className="hidden space-y-6 lg:col-span-6 lg:block">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-200/80 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs backdrop-blur-xs">
            <UtensilsCrossed className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Rodzinny Planer Posiłków
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-stone-900">
              Spokojna głowa przy planowaniu domowych posiłków.
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-stone-600">
              Jedno wspólne miejsce dla całej rodziny: ulubione przepisy, szybki jadłospis i
              inteligentna lista zakupów gotowa na wyjście do sklepu.
            </p>
          </div>

          <div className="space-y-3.5 pt-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-stone-200/80 bg-white/75 p-4 shadow-2xs backdrop-blur-xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-stone-900">{item.title}</p>
                    <p className="text-xs leading-relaxed text-stone-600">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="flex justify-center lg:col-span-6">{children}</section>
      </div>
    </main>
  );
}
