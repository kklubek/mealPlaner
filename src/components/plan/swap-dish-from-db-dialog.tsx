"use client";

import * as React from "react";
import Link from "next/link";
import type { DishCategory } from "@prisma/client";
import { Check, Clock, Search, Sparkles, Star } from "lucide-react";
import { formatPolishAverageScore } from "@/lib/dish-ratings";
import { formatPolishDayMonth } from "@/lib/date-utils";
import {
  DISH_CATEGORY_LABELS,
  MEAL_SLOT_LABELS,
  PROTEIN_TYPE_LABELS,
} from "@/lib/labels";
import {
  filterAndSortDishesForSwap,
  findPairedLeftoverEntry,
  normalizeEntryDateString,
  type SwapCategoryFilter,
} from "@/lib/meal-plan-operations";
import { PROTEIN_TYPE_BADGE_CLASS } from "@/lib/ui-theme";
import { cn } from "@/lib/utils";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type {
  DishOptionDto,
  MealPlanEntryDto,
} from "@/components/plan/types";

interface SwapDishFromDbDialogProps {
  entry: MealPlanEntryDto | null;
  allWeekEntries: readonly MealPlanEntryDto[];
  dishes: readonly DishOptionDto[];
  onClose: () => void;
  onSwapped: (args: {
    updatedEntries: MealPlanEntryDto[];
    message: string;
  }) => void;
  onOpenRegenerateAi: (entry: MealPlanEntryDto) => void;
}

const ALL_CATEGORIES: readonly DishCategory[] = [
  "BREAKFAST",
  "SOUP",
  "MAIN_COURSE",
  "ONE_POT",
  "DINNER",
  "SNACK_DESSERT",
];

export function SwapDishFromDbDialog({
  entry,
  allWeekEntries,
  dishes,
  onClose,
  onSwapped,
  onOpenRegenerateAi,
}: SwapDishFromDbDialogProps) {
  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] =
    React.useState<SwapCategoryFilter>("SLOT_MATCH");
  const [selectedDishId, setSelectedDishId] = React.useState<string>("");
  const [servings, setServings] = React.useState("4");
  const [updatePairedLeftover, setUpdatePairedLeftover] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!entry) {
      return;
    }
    setQuery("");
    setCategoryFilter("SLOT_MATCH");
    setSelectedDishId("");
    setServings(String(entry.servings));
    setUpdatePairedLeftover(true);
    setError(null);
  }, [entry]);

  const pairedEntry = React.useMemo(() => {
    if (!entry) {
      return null;
    }
    return findPairedLeftoverEntry(entry, allWeekEntries);
  }, [entry, allWeekEntries]);

  const filteredDishes = React.useMemo(() => {
    if (!entry) {
      return [];
    }
    return filterAndSortDishesForSwap(dishes, {
      query,
      categoryFilter,
      slot: entry.slot,
      currentDishId: entry.dishId,
    });
  }, [dishes, query, categoryFilter, entry]);

  const selectedDish = React.useMemo(
    () => dishes.find((d) => d.id === selectedDishId) ?? null,
    [dishes, selectedDishId],
  );

  const entryTitle = entry?.dish?.name ?? entry?.customTitle ?? "Posiłek";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || !selectedDish) {
      return;
    }

    const parsedServings = Number.parseInt(servings, 10);
    const safeServings =
      Number.isFinite(parsedServings) &&
      parsedServings >= 1 &&
      parsedServings <= 30
        ? parsedServings
        : entry.servings;

    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/meal-plans/${encodeURIComponent(entry.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dishId: selectedDish.id,
            servings: safeServings,
            updatePairedLeftover: pairedEntry ? updatePairedLeftover : false,
          }),
        },
      );

      const data = (await response.json().catch(() => null)) as {
        entry?: MealPlanEntryDto;
        updatedEntries?: MealPlanEntryDto[];
        error?: string;
      } | null;

      if (!response.ok || (!data?.entry && !data?.updatedEntries)) {
        setError(data?.error ?? "Nie udało się zamienić potrawy.");
        return;
      }

      const updatedEntries =
        data.updatedEntries ?? (data.entry ? [data.entry] : []);
      const message =
        pairedEntry && updatePairedLeftover
          ? `Zamieniono na „${selectedDish.name}” (razem z Dniem 2).`
          : `Zamieniono na „${selectedDish.name}”.`;

      onSwapped({ updatedEntries, message });
      onClose();
    } catch {
      setError("Błąd połączenia z serwerem podczas zamiany potrawy.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Zamień potrawę z bazy"
      description={
        entry
          ? `Obecnie: „${entryTitle}” (${formatPolishDayMonth(normalizeEntryDateString(entry.date))} · ${MEAL_SLOT_LABELS[entry.slot]})`
          : undefined
      }
      className="sm:max-w-2xl"
    >
      {entry ? (
        dishes.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              Domowa baza potraw jest jeszcze pusta. Dodaj pierwszą potrawę albo
              wygeneruj nową propozycję przez AI.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Zamknij
              </Button>
              <Link href="/dishes/new">
                <Button type="button" variant="outline">
                  Dodaj potrawę
                </Button>
              </Link>
              <Button
                type="button"
                variant="ai"
                onClick={() => {
                  const target = entry;
                  onClose();
                  onOpenRegenerateAi(target);
                }}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Wygeneruj z AI
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Szukaj po nazwie potrawy lub tagu..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("SLOT_MATCH")}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  categoryFilter === "SLOT_MATCH"
                    ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                )}
              >
                Pasujące do slotu
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  categoryFilter === "ALL"
                    ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                )}
              >
                Wszystkie
              </button>
              {ALL_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setCategoryFilter(category)}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    categoryFilter === category
                      ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                  )}
                >
                  {DISH_CATEGORY_LABELS[category]}
                </button>
              ))}
            </div>

            <div className="max-h-[300px] space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-2">
              {filteredDishes.length === 0 ? (
                <div className="space-y-2 py-8 text-center">
                  <p className="text-sm text-[var(--muted-foreground)]">
                    Brak potraw pasujących do wybranych filtrów.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {categoryFilter !== "ALL" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setCategoryFilter("ALL")}
                      >
                        Pokaż wszystkie kategorie
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ai"
                      onClick={() => {
                        const target = entry;
                        onClose();
                        onOpenRegenerateAi(target);
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Wygeneruj z AI
                    </Button>
                  </div>
                </div>
              ) : (
                filteredDishes.map((dish) => {
                  const isCurrent = dish.id === entry.dishId;
                  const isSelected = dish.id === selectedDishId;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => setSelectedDishId(dish.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all",
                        isCurrent
                          ? "cursor-default border-[var(--border)] bg-[var(--surface-subtle)] opacity-60"
                          : isSelected
                            ? "border-[var(--primary)] bg-[var(--accent)]/60 shadow-2xs"
                            : "border-transparent bg-[var(--card)] hover:border-stone-300",
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--foreground)]">
                            {dish.name}
                          </span>
                          {isCurrent ? (
                            <Badge variant="outline" className="text-[10px]">
                              Obecna
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                          <span>{DISH_CATEGORY_LABELS[dish.category]}</span>
                          <span
                            className={cn(
                              "rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                              PROTEIN_TYPE_BADGE_CLASS[dish.proteinType],
                            )}
                          >
                            {PROTEIN_TYPE_LABELS[dish.proteinType]}
                          </span>
                          {dish.prepTimeMinutes ? (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {dish.prepTimeMinutes} min
                            </span>
                          ) : null}
                          {dish.ratingSummary.averageScore !== null ? (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-amber-800 tabular-nums">
                              <Star
                                className="h-3 w-3 fill-amber-400 text-amber-500"
                                aria-hidden="true"
                              />
                              {formatPolishAverageScore(
                                dish.ratingSummary.averageScore,
                              )}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isSelected ? (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-end gap-2">
                <div className="w-28 space-y-1">
                  <Label htmlFor="swap-db-servings" className="text-xs">
                    Porcje
                  </Label>
                  <Input
                    id="swap-db-servings"
                    type="number"
                    min={1}
                    max={30}
                    value={servings}
                    onChange={(event) => setServings(event.target.value)}
                  />
                </div>
                {selectedDish &&
                String(selectedDish.defaultServings) !== servings ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setServings(String(selectedDish.defaultServings))
                    }
                  >
                    Ustaw domyślne: {selectedDish.defaultServings} p.
                  </Button>
                ) : null}
              </div>

              <p className="text-[11px] text-[var(--muted-foreground)]">
                Szukasz czegoś nowego?{" "}
                <button
                  type="button"
                  onClick={() => {
                    const target = entry;
                    onClose();
                    onOpenRegenerateAi(target);
                  }}
                  className="cursor-pointer font-semibold text-[var(--primary)] hover:underline"
                >
                  Wygeneruj z AI
                </button>
              </p>
            </div>

            {pairedEntry ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="swap-db-paired"
                    className="text-sm font-medium"
                  >
                    Zamień także w powiązanym Dniu 2 (
                    {formatPolishDayMonth(pairedEntry.date)})
                  </Label>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Oba dni zostaną spójnie zaktualizowane w jednej transakcji.
                  </p>
                </div>
                <Switch
                  id="swap-db-paired"
                  checked={updatePairedLeftover}
                  onCheckedChange={setUpdatePairedLeftover}
                />
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Anuluj
              </Button>
              <Button type="submit" disabled={isSaving || !selectedDish}>
                {isSaving ? "Zapisywanie..." : "Zamień potrawę"}
              </Button>
            </div>
          </form>
        )
      ) : null}
    </Dialog>
  );
}
