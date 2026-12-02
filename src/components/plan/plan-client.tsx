"use client";

import * as React from "react";
import Link from "next/link";
import type { MealSlot } from "@prisma/client";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  addDays,
  formatPolishDayMonth,
  formatPolishWeekRange,
  getMondayOfWeek,
  getPolishWeekdayName,
  getPolishWeekdayShort,
  getWeekDates,
} from "@/lib/date-utils";
import {
  DISH_CATEGORY_LABELS,
  MEAL_SLOT_LABELS,
  MEAL_SLOT_ORDER,
} from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { AutoPlannerDialog } from "@/components/plan/auto-planner-dialog";
import type {
  DishOptionDto,
  MealPlanEntryDto,
} from "@/components/plan/types";

interface PlanClientProps {
  initialMonday: string;
  todayStr: string;
  initialEntries: MealPlanEntryDto[];
  dishes: DishOptionDto[];
}

function normalizeEntryDate(value: string): string {
  return value.slice(0, 10);
}

function sortEntriesBySlot(entries: MealPlanEntryDto[]): MealPlanEntryDto[] {
  return [...entries].sort(
    (a, b) => MEAL_SLOT_ORDER.indexOf(a.slot) - MEAL_SLOT_ORDER.indexOf(b.slot),
  );
}

export function PlanClient({
  initialMonday,
  todayStr,
  initialEntries,
  dishes,
}: PlanClientProps) {
  const [weekMonday, setWeekMonday] = React.useState(initialMonday);
  const [selectedMobileDate, setSelectedMobileDate] = React.useState(() => {
    const week = getWeekDates(initialMonday);
    return week.includes(todayStr) ? todayStr : initialMonday;
  });

  const [entries, setEntries] = React.useState<MealPlanEntryDto[]>(initialEntries);
  const [isLoadingWeek, setIsLoadingWeek] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<{
    type: "success" | "destructive";
    text: string;
  } | null>(null);

  // Add meal dialog state
  const [addDialogOpen, setAddDialogOpen] = React.useState(false);
  const [addDate, setAddDate] = React.useState(todayStr);
  const [addSlot, setAddSlot] = React.useState<MealSlot>("MAIN");
  const [addDishSearch, setAddDishSearch] = React.useState("");
  const [addDishId, setAddDishId] = React.useState(dishes[0]?.id ?? "");
  const [addServings, setAddServings] = React.useState(
    String(dishes[0]?.defaultServings ?? 4),
  );
  const [addIsLeftover, setAddIsLeftover] = React.useState(false);
  const [isSavingEntry, setIsSavingEntry] = React.useState(false);

  // Copy meal dialog state
  const [copyEntry, setCopyEntry] = React.useState<MealPlanEntryDto | null>(null);
  const [copyTargetDate, setCopyTargetDate] = React.useState(todayStr);
  const [copyIsLeftover, setCopyIsLeftover] = React.useState(true);
  const [isCopying, setIsCopying] = React.useState(false);

  // Auto-planner AI dialog state
  const [autoPlannerOpen, setAutoPlannerOpen] = React.useState(false);

  const weekDates = React.useMemo(() => getWeekDates(weekMonday), [weekMonday]);

  const entriesByDate = React.useMemo(() => {
    const map = new Map<string, MealPlanEntryDto[]>();
    for (const dateStr of weekDates) {
      map.set(dateStr, []);
    }
    for (const entry of entries) {
      const key = normalizeEntryDate(entry.date);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, sortEntriesBySlot(list));
    }
    return map;
  }, [entries, weekDates]);

  const filteredAddDishes = React.useMemo(() => {
    const q = addDishSearch.trim().toLowerCase();
    if (!q) {
      return dishes;
    }
    return dishes.filter((dish) => dish.name.toLowerCase().includes(q));
  }, [dishes, addDishSearch]);

  async function loadWeek(targetMonday: string) {
    setIsLoadingWeek(true);
    const sunday = addDays(targetMonday, 6);
    try {
      const response = await fetch(
        `/api/meal-plans?from=${encodeURIComponent(targetMonday)}&to=${encodeURIComponent(sunday)}`,
      );
      const data = (await response.json()) as {
        entries?: MealPlanEntryDto[];
        error?: string;
      };
      if (!response.ok || !data.entries) {
        setStatusMessage({
          type: "destructive",
          text: data.error ?? "Nie udało się pobrać planu tygodnia.",
        });
        return;
      }

      setWeekMonday(targetMonday);
      setEntries(data.entries);
      const nextWeek = getWeekDates(targetMonday);
      setSelectedMobileDate(nextWeek.includes(todayStr) ? todayStr : targetMonday);
    } catch {
      setStatusMessage({
        type: "destructive",
        text: "Błąd połączenia z serwerem podczas ładowania tygodnia.",
      });
    } finally {
      setIsLoadingWeek(false);
    }
  }

  function openAddModal(dateStr: string) {
    setStatusMessage(null);
    setAddDate(dateStr);
    setAddSlot("MAIN");
    setAddDishSearch("");
    const firstDish = dishes[0];
    setAddDishId(firstDish?.id ?? "");
    setAddServings(String(firstDish?.defaultServings ?? 4));
    setAddIsLeftover(false);
    setAddDialogOpen(true);
  }

  async function handleCreateEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!addDishId) {
      return;
    }
    setIsSavingEntry(true);
    setStatusMessage(null);

    const parsedServings = Number.parseInt(addServings, 10);
    try {
      const response = await fetch("/api/meal-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId: addDishId,
          date: addDate,
          slot: addSlot,
          servings:
            Number.isFinite(parsedServings) && parsedServings >= 1 && parsedServings <= 30
              ? parsedServings
              : 4,
          isLeftover: addIsLeftover,
        }),
      });
      const data = (await response.json()) as {
        entry?: MealPlanEntryDto;
        error?: string;
      };
      if (!response.ok || !data.entry) {
        setStatusMessage({
          type: "destructive",
          text: data.error ?? "Nie udało się dodać posiłku.",
        });
        return;
      }

      setEntries((prev) => [...prev, data.entry as MealPlanEntryDto]);
      setAddDialogOpen(false);
    } catch {
      setStatusMessage({
        type: "destructive",
        text: "Błąd połączenia z serwerem.",
      });
    } finally {
      setIsSavingEntry(false);
    }
  }

  async function handleChangeServings(entry: MealPlanEntryDto, delta: number) {
    const nextServings = Math.min(30, Math.max(1, entry.servings + delta));
    if (nextServings === entry.servings) {
      return;
    }

    setEntries((prev) =>
      prev.map((item) =>
        item.id === entry.id ? { ...item, servings: nextServings } : item,
      ),
    );

    try {
      const response = await fetch(`/api/meal-plans/${encodeURIComponent(entry.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ servings: nextServings }),
      });
      if (!response.ok) {
        await loadWeek(weekMonday);
      }
    } catch {
      await loadWeek(weekMonday);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    setStatusMessage(null);
    const previous = entries;
    setEntries((prev) => prev.filter((item) => item.id !== entryId));

    try {
      const response = await fetch(`/api/meal-plans/${encodeURIComponent(entryId)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        setEntries(previous);
        setStatusMessage({
          type: "destructive",
          text: "Nie udało się usunąć posiłku z kalendarza.",
        });
      }
    } catch {
      setEntries(previous);
      setStatusMessage({
        type: "destructive",
        text: "Błąd połączenia z serwerem.",
      });
    }
  }

  function openCopyModal(entry: MealPlanEntryDto) {
    const sourceDate = normalizeEntryDate(entry.date);
    setCopyEntry(entry);
    setCopyTargetDate(addDays(sourceDate, 1));
    setCopyIsLeftover(true);
  }

  async function handleConfirmCopy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!copyEntry) {
      return;
    }

    setIsCopying(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/meal-plans/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: copyEntry.id,
          targetDate: copyTargetDate,
          isLeftover: copyIsLeftover,
        }),
      });
      const data = (await response.json()) as {
        entry?: MealPlanEntryDto;
        error?: string;
      };
      if (!response.ok || !data.entry) {
        setStatusMessage({
          type: "destructive",
          text: data.error ?? "Nie udało się skopiować posiłku.",
        });
        return;
      }

      const copiedDate = normalizeEntryDate(data.entry.date);
      if (weekDates.includes(copiedDate)) {
        setEntries((prev) => [...prev, data.entry as MealPlanEntryDto]);
      }
      setCopyEntry(null);
      setStatusMessage({
        type: "success",
        text: `Skopiowano posiłek na dzień ${formatPolishDayMonth(copiedDate)}.`,
      });
    } catch {
      setStatusMessage({
        type: "destructive",
        text: "Błąd połączenia z serwerem podczas kopiowania.",
      });
    } finally {
      setIsCopying(false);
    }
  }

  function renderEntryCard(entry: MealPlanEntryDto, compact = false) {
    const title = entry.dish?.name ?? entry.customTitle ?? "Posiłek";
    return (
      <div
        key={entry.id}
        className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-1">
          <Badge variant="secondary" className="text-[10px]">
            {MEAL_SLOT_LABELS[entry.slot]}
          </Badge>
          {entry.isLeftover ? (
            <Badge variant="warning" className="text-[10px]">
              Dzień 2 (z wczoraj)
            </Badge>
          ) : null}
        </div>

        <div>
          {entry.dish ? (
            <Link
              href={`/dishes/${entry.dish.id}`}
              className="line-clamp-2 text-sm font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline"
            >
              {title}
            </Link>
          ) : (
            <p className="line-clamp-2 text-sm font-semibold text-[var(--foreground)]">
              {title}
            </p>
          )}
          {!entry.dish ? (
            <p className="text-[10px] text-[var(--muted-foreground)]">
              Wpis tymczasowy (bez zapisu w bazie)
            </p>
          ) : null}
        </div>

        <div
          className={`flex items-center justify-between gap-1 pt-0.5 ${
            compact ? "flex-wrap" : ""
          }`}
        >
          <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--secondary)]/40 px-1 py-0.5">
            <button
              type="button"
              aria-label="Zmniejsz porcje"
              onClick={() => handleChangeServings(entry, -1)}
              className="cursor-pointer rounded p-0.5 hover:bg-[var(--secondary)]"
            >
              <Minus className="h-3 w-3" aria-hidden="true" />
            </button>
            <span className="min-w-9 text-center text-[11px] font-medium">
              {entry.servings} p.
            </span>
            <button
              type="button"
              aria-label="Zwiększ porcje"
              onClick={() => handleChangeServings(entry, 1)}
              className="cursor-pointer rounded p-0.5 hover:bg-[var(--secondary)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Kopiuj na kolejny dzień (na 2 dni)"
              aria-label="Kopiuj na kolejny dzień"
              onClick={() => openCopyModal(entry)}
              className="cursor-pointer rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              title="Usuń z kalendarza"
              aria-label="Usuń z kalendarza"
              onClick={() => handleDeleteEntry(entry.id)}
              className="cursor-pointer rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-red-50 hover:text-[var(--destructive)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentWeekMonday = getMondayOfWeek(todayStr);
  const mobileEntries = entriesByDate.get(selectedMobileDate) ?? [];

  return (
    <div className="space-y-5">
      {/* Nagłówek i akcje */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Planer Posiłków
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Tydzień: <span className="font-medium text-[var(--foreground)]">{formatPolishWeekRange(weekMonday)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => setAutoPlannerOpen(true)}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Zaplanuj automatycznie z AI
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => openAddModal(selectedMobileDate)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Dodaj posiłek
          </Button>
        </div>
      </div>

      {/* Nawigacja tygodniowa */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isLoadingWeek}
          onClick={() => loadWeek(addDays(weekMonday, -7))}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Poprzedni tydzień
        </Button>

        <Button
          type="button"
          variant={weekMonday === currentWeekMonday ? "secondary" : "outline"}
          size="sm"
          disabled={isLoadingWeek}
          onClick={() => loadWeek(currentWeekMonday)}
        >
          Bieżący tydzień
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isLoadingWeek}
          onClick={() => loadWeek(addDays(weekMonday, 7))}
        >
          Następny tydzień
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {statusMessage ? (
        <Alert variant={statusMessage.type}>
          <AlertDescription>{statusMessage.text}</AlertDescription>
        </Alert>
      ) : null}

      {/* Widok Desktop: 7 kolumn */}
      <div className="hidden gap-3 md:grid md:grid-cols-7">
        {weekDates.map((dateStr) => {
          const dayEntries = entriesByDate.get(dateStr) ?? [];
          const isToday = dateStr === todayStr;

          return (
            <div
              key={dateStr}
              className={`flex min-h-[260px] flex-col rounded-xl border p-2.5 ${
                isToday
                  ? "border-[var(--primary)] bg-[var(--accent)]/30"
                  : "border-[var(--border)] bg-[var(--secondary)]/30"
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between border-b border-[var(--border)]/70 pb-2">
                <div>
                  <p className="text-xs font-bold text-[var(--foreground)]">
                    {getPolishWeekdayShort(dateStr)}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    {formatPolishDayMonth(dateStr)}
                  </p>
                </div>
                <button
                  type="button"
                  title="Dodaj posiłek tego dnia"
                  aria-label={`Dodaj posiłek ${formatPolishDayMonth(dateStr)}`}
                  onClick={() => openAddModal(dateStr)}
                  className="cursor-pointer rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--primary)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 space-y-2">
                {dayEntries.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-[var(--muted-foreground)]">
                    Brak planów
                  </p>
                ) : (
                  dayEntries.map((entry) => renderEntryCard(entry, true))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Widok Mobile: poziomy pasek dni + lista slotów wybranego dnia */}
      <div className="space-y-4 md:hidden">
        <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5">
          {weekDates.map((dateStr) => {
            const count = (entriesByDate.get(dateStr) ?? []).length;
            const isSelected = dateStr === selectedMobileDate;
            const isToday = dateStr === todayStr;
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedMobileDate(dateStr)}
                className={`flex cursor-pointer flex-col items-center rounded-lg py-2 text-center transition-colors ${
                  isSelected
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : isToday
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                      : "text-[var(--foreground)] hover:bg-[var(--secondary)]"
                }`}
              >
                <span className="text-[10px] font-medium">
                  {getPolishWeekdayShort(dateStr)}
                </span>
                <span className="text-xs font-bold">
                  {dateStr.slice(8, 10)}
                </span>
                <span
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                    count > 0
                      ? isSelected
                        ? "bg-white"
                        : "bg-[var(--primary)]"
                      : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  {getPolishWeekdayName(selectedMobileDate)}
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {formatPolishDayMonth(selectedMobileDate)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAddModal(selectedMobileDate)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Dodaj
              </Button>
            </div>

            {mobileEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--muted-foreground)]">
                Brak zaplanowanych posiłków na ten dzień.
              </p>
            ) : (
              <div className="space-y-2.5">
                {mobileEntries.map((entry) => renderEntryCard(entry, false))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal dodawania posiłku */}
      <Dialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        title="Dodaj posiłek do planu"
        description="Wybierz dzień, porę posiłku oraz potrawę z domowej bazy."
      >
        {dishes.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              Domowa baza potraw jest jeszcze pusta. Możesz dodać pierwszą potrawę w Książce
              kucharskiej albo użyć przycisku „Zaplanuj automatycznie z AI”.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
                Zamknij
              </Button>
              <Link href="/dishes/new">
                <Button>Dodaj potrawę</Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateEntry} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="plan-add-date">Data</Label>
                <Input
                  id="plan-add-date"
                  type="date"
                  required
                  value={addDate}
                  onChange={(event) => setAddDate(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-add-slot">Slot</Label>
                <Select
                  id="plan-add-slot"
                  value={addSlot}
                  onChange={(event) => setAddSlot(event.target.value as MealSlot)}
                >
                  {MEAL_SLOT_ORDER.map((slot) => (
                    <option key={slot} value={slot}>
                      {MEAL_SLOT_LABELS[slot]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-add-dish-search">Szukaj potrawy</Label>
              <Input
                id="plan-add-dish-search"
                value={addDishSearch}
                onChange={(event) => {
                  const nextQuery = event.target.value;
                  setAddDishSearch(nextQuery);
                  const firstMatch = dishes.find((d) =>
                    d.name.toLowerCase().includes(nextQuery.trim().toLowerCase()),
                  );
                  if (firstMatch) {
                    setAddDishId(firstMatch.id);
                    setAddServings(String(firstMatch.defaultServings));
                  }
                }}
                placeholder="Wpisz fragment nazwy..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-add-dish-select">Potrawa z bazy</Label>
              <Select
                id="plan-add-dish-select"
                required
                value={addDishId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setAddDishId(nextId);
                  const found = dishes.find((d) => d.id === nextId);
                  if (found) {
                    setAddServings(String(found.defaultServings));
                  }
                }}
              >
                {filteredAddDishes.map((dish) => (
                  <option key={dish.id} value={dish.id}>
                    {dish.name} ({DISH_CATEGORY_LABELS[dish.category]})
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="plan-add-servings">Liczba porcji</Label>
                <Input
                  id="plan-add-servings"
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={addServings}
                  onChange={(event) => setAddServings(event.target.value)}
                />
              </div>

              <div className="flex items-end pb-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="plan-add-leftover"
                    checked={addIsLeftover}
                    onCheckedChange={setAddIsLeftover}
                  />
                  <Label htmlFor="plan-add-leftover" className="text-xs">
                    Dzień 2 (z wczoraj)
                  </Label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddDialogOpen(false)}
              >
                Anuluj
              </Button>
              <Button type="submit" disabled={isSavingEntry || !addDishId}>
                {isSavingEntry ? "Zapisywanie..." : "Dodaj do planu"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Modal kopiowania posiłku (na 2 dni) */}
      <Dialog
        open={copyEntry !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCopyEntry(null);
          }
        }}
        title="Skopiuj posiłek na kolejny dzień"
        description={
          copyEntry
            ? `Kopiujesz „${copyEntry.dish?.name ?? copyEntry.customTitle ?? "Posiłek"}”. Oznaczenie jako Dzień 2 sprawia, że lista zakupów nie podwoi składników.`
            : undefined
        }
      >
        <form onSubmit={handleConfirmCopy} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="copy-target-date">Data docelowa</Label>
            <Input
              id="copy-target-date"
              type="date"
              required
              value={copyTargetDate}
              onChange={(event) => setCopyTargetDate(event.target.value)}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="copy-is-leftover" className="text-sm font-medium">
                Gotowanie na 2 dni (pomiń na liście zakupów)
              </Label>
              <p className="text-xs text-[var(--muted-foreground)]">
                Składniki zostaną policzone tylko raz dla dnia pierwszego.
              </p>
            </div>
            <Switch
              id="copy-is-leftover"
              checked={copyIsLeftover}
              onCheckedChange={setCopyIsLeftover}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCopyEntry(null)}
            >
              Anuluj
            </Button>
            <Button type="submit" disabled={isCopying}>
              {isCopying ? "Kopiowanie..." : "Skopiuj posiłek"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Auto-Planera Tygodniowego AI */}
      <AutoPlannerDialog
        open={autoPlannerOpen}
        onOpenChange={setAutoPlannerOpen}
        defaultStartDate={weekMonday}
        dishes={dishes}
        onCommitted={async (msg) => {
          setStatusMessage({ type: "success", text: msg });
          await loadWeek(weekMonday);
        }}
      />
    </div>
  );
}
