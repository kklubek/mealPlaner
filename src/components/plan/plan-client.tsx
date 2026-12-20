"use client";

import * as React from "react";
import Link from "next/link";
import type { MealSlot } from "@prisma/client";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Minus,
  Plus,
  ShoppingCart,
  Sparkles,
  Star,
} from "lucide-react";
import type { FamilyDietaryPreferences } from "@/lib/ai/meal-plan-protein";
import {
  formatPolishAverageScore,
  type DishRatingSummary,
} from "@/lib/dish-ratings";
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
import { MEAL_SLOT_THEME } from "@/lib/ui-theme";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AutoPlannerDialog,
  type AutoPlanBackgroundStatus,
} from "@/components/plan/auto-planner-dialog";
import { EntryActionsMenu } from "@/components/plan/entry-actions-menu";
import { MoveEntryDialog } from "@/components/plan/move-entry-dialog";
import { RegenerateEntryDialog } from "@/components/plan/regenerate-entry-dialog";
import { SwapDishFromDbDialog } from "@/components/plan/swap-dish-from-db-dialog";
import { DishRatingDialog } from "@/components/dishes/dish-rating-dialog";
import {
  findPairedLeftoverEntry,
  findSwapCandidateInSlot,
  normalizeEntryDateString,
} from "@/lib/meal-plan-operations";
import type {
  DishOptionDto,
  MealPlanEntryDto,
} from "@/components/plan/types";

interface PlanClientProps {
  initialMonday: string;
  todayStr: string;
  initialEntries: MealPlanEntryDto[];
  dishes: DishOptionDto[];
  familyPreferences: FamilyDietaryPreferences;
  currentUserId: string;
}

function normalizeEntryDate(value: string): string {
  return value.slice(0, 10);
}

function sortEntriesBySlot(entries: MealPlanEntryDto[]): MealPlanEntryDto[] {
  return [...entries].sort(
    (a, b) => MEAL_SLOT_ORDER.indexOf(a.slot) - MEAL_SLOT_ORDER.indexOf(b.slot),
  );
}

function formatEntriesCountLabel(count: number): string {
  if (count === 1) {
    return "1 posiłek";
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} posiłki`;
  }
  return `${count} posiłków`;
}

export function PlanClient({
  initialMonday,
  todayStr,
  initialEntries,
  dishes,
  familyPreferences,
  currentUserId,
}: PlanClientProps) {
  const [weekMonday, setWeekMonday] = React.useState(initialMonday);
  const [selectedMobileDate, setSelectedMobileDate] = React.useState(() => {
    const week = getWeekDates(initialMonday);
    return week.includes(todayStr) ? todayStr : initialMonday;
  });

  const [entries, setEntries] = React.useState<MealPlanEntryDto[]>(initialEntries);
  const [dishOptions, setDishOptions] = React.useState<DishOptionDto[]>(dishes);
  React.useEffect(() => {
    setDishOptions(dishes);
  }, [dishes]);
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

  // Move / swap from DB / regenerate AI dialogs state
  const [moveState, setMoveState] = React.useState<{
    entry: MealPlanEntryDto;
    initialTargetDate: string | null;
  } | null>(null);
  const [swapDbEntry, setSwapDbEntry] = React.useState<MealPlanEntryDto | null>(
    null,
  );
  const [regenerateEntry, setRegenerateEntry] =
    React.useState<MealPlanEntryDto | null>(null);

  // Desktop drag-and-drop state
  const [draggedEntryId, setDraggedEntryId] = React.useState<string | null>(
    null,
  );
  const [dragOverDate, setDragOverDate] = React.useState<string | null>(null);

  // Auto-planner AI dialog state
  const [autoPlannerOpen, setAutoPlannerOpen] = React.useState(false);
  const [autoPlanBgStatus, setAutoPlanBgStatus] =
    React.useState<AutoPlanBackgroundStatus>(null);

  // Quick rating dialog state
  const [ratingTarget, setRatingTarget] = React.useState<{
    dishId: string;
    dishName: string;
    summary: DishRatingSummary;
  } | null>(null);

  function handleDishRated(dishId: string, nextSummary: DishRatingSummary) {
    setEntries((prev) =>
      prev.map((item) =>
        item.dish && item.dish.id === dishId
          ? {
              ...item,
              dish: {
                ...item.dish,
                ratingSummary: nextSummary,
              },
            }
          : item,
      ),
    );
    setDishOptions((prev) =>
      prev.map((dish) =>
        dish.id === dishId
          ? {
              ...dish,
              ratingSummary: nextSummary,
            }
          : dish,
      ),
    );
    setRatingTarget((prev) =>
      prev && prev.dishId === dishId
        ? { ...prev, summary: nextSummary }
        : prev,
    );
  }

  const weekDates = React.useMemo(() => getWeekDates(weekMonday), [weekMonday]);
  const weekSunday = React.useMemo(() => addDays(weekMonday, 6), [weekMonday]);

  function mergeUpdatedEntries(updatedEntries: MealPlanEntryDto[]) {
    if (updatedEntries.length === 0) {
      return;
    }
    const updatedMap = new Map(updatedEntries.map((item) => [item.id, item]));
    const weekSet = new Set(weekDates);

    setEntries((prev) => {
      const remaining = prev.filter((item) => !updatedMap.has(item.id));
      const additions = updatedEntries.filter((item) =>
        weekSet.has(normalizeEntryDateString(item.date)),
      );
      return [...remaining, ...additions];
    });
  }

  function appendCreatedDish(createdDish: DishOptionDto | null) {
    if (!createdDish) {
      return;
    }
    setDishOptions((prev) => {
      if (prev.some((dish) => dish.id === createdDish.id)) {
        return prev;
      }
      return [...prev, createdDish].sort((a, b) =>
        a.name.localeCompare(b.name, "pl", { sensitivity: "base" }),
      );
    });
  }

  async function quickMoveEntry(entry: MealPlanEntryDto, targetDate: string) {
    const previousEntries = entries;
    const entryTitle = entry.dish?.name ?? entry.customTitle ?? "Posiłek";
    setStatusMessage(null);
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entry.id ? { ...item, date: targetDate } : item,
      ),
    );

    try {
      const response = await fetch(
        `/api/meal-plans/${encodeURIComponent(entry.id)}/move`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetDate,
            targetSlot: entry.slot,
            movePairedLeftover: false,
            swapWithEntryId: null,
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        entries?: MealPlanEntryDto[];
        error?: string;
      } | null;

      if (!response.ok || !data?.entries) {
        setEntries(previousEntries);
        setStatusMessage({
          type: "destructive",
          text: data?.error ?? "Nie udało się przenieść posiłku.",
        });
        return;
      }

      mergeUpdatedEntries(data.entries);
      setStatusMessage({
        type: "success",
        text: `Przeniesiono „${entryTitle}” na ${formatPolishDayMonth(targetDate)}.`,
      });
    } catch {
      setEntries(previousEntries);
      setStatusMessage({
        type: "destructive",
        text: "Błąd połączenia z serwerem podczas przenoszenia posiłku.",
      });
    }
  }

  function handleCardDragStart(
    event: React.DragEvent<HTMLDivElement>,
    entry: MealPlanEntryDto,
  ) {
    setDraggedEntryId(entry.id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", entry.id);
  }

  function handleCardDragEnd() {
    setDraggedEntryId(null);
    setDragOverDate(null);
  }

  function handleDayDragOver(
    event: React.DragEvent<HTMLDivElement>,
    dateStr: string,
  ) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverDate !== dateStr) {
      setDragOverDate(dateStr);
    }
  }

  function handleDayDragLeave(
    event: React.DragEvent<HTMLDivElement>,
    dateStr: string,
  ) {
    const related = event.relatedTarget as Node | null;
    if (related && event.currentTarget.contains(related)) {
      return;
    }
    if (dragOverDate === dateStr) {
      setDragOverDate(null);
    }
  }

  function handleDayDrop(
    event: React.DragEvent<HTMLDivElement>,
    targetDate: string,
  ) {
    event.preventDefault();
    const droppedId =
      event.dataTransfer.getData("text/plain") || draggedEntryId;
    setDraggedEntryId(null);
    setDragOverDate(null);

    if (!droppedId) {
      return;
    }

    const source = entries.find((item) => item.id === droppedId);
    if (!source) {
      return;
    }

    if (normalizeEntryDateString(source.date) === targetDate) {
      return;
    }

    const paired = findPairedLeftoverEntry(source, entries);
    const collision = findSwapCandidateInSlot(
      source.id,
      targetDate,
      source.slot,
      entries,
    );

    if (paired || collision) {
      setMoveState({ entry: source, initialTargetDate: targetDate });
      return;
    }

    void quickMoveEntry(source, targetDate);
  }
  const currentWeekScheduledSlots = React.useMemo(
    () =>
      entries.map((entry) => ({
        date: normalizeEntryDate(entry.date),
        slot: entry.slot,
      })),
    [entries],
  );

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
      return dishOptions;
    }
    return dishOptions.filter((dish) => dish.name.toLowerCase().includes(q));
  }, [dishOptions, addDishSearch]);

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
    const firstDish = dishOptions[0];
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
    const slotTheme = MEAL_SLOT_THEME[entry.slot];
    const SlotIcon = slotTheme.icon;

    const isDragging = draggedEntryId === entry.id;

    return (
      <div
        key={entry.id}
        draggable={compact}
        onDragStart={
          compact ? (event) => handleCardDragStart(event, entry) : undefined
        }
        onDragEnd={compact ? handleCardDragEnd : undefined}
        className={cn(
          "group relative rounded-xl border border-[var(--border)] bg-[var(--card)] pl-3.5 pr-2 py-2.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-all hover:border-stone-300 hover:shadow-sm",
          compact && "md:cursor-grab md:active:cursor-grabbing",
          isDragging && "opacity-45 ring-2 ring-[var(--primary)]/40",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-0 bottom-0 left-0 w-1 rounded-l-xl",
            slotTheme.barClass,
          )}
        />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1">
              {compact ? (
                <GripVertical
                  aria-hidden="true"
                  className="hidden h-3.5 w-3.5 shrink-0 text-stone-300 transition-colors group-hover:text-stone-400 md:inline-flex"
                />
              ) : null}
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  slotTheme.badgeClass,
                )}
              >
                <SlotIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                {compact ? slotTheme.shortLabel : MEAL_SLOT_LABELS[entry.slot]}
              </span>
            </div>
            {entry.isLeftover ? (
              <Badge
                variant="warning"
                className="text-[10px]"
                title="Gotowanie na 2 dni (z wczoraj) — porcje tego dnia są sumowane na liście zakupów razem z Dniem 1"
              >
                Dzień 2
              </Badge>
            ) : null}
          </div>

          <div>
            {entry.dish ? (
              <Link
                href={`/dishes/${entry.dish.id}`}
                className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--foreground)] transition-colors hover:text-[var(--primary)] hover:underline"
              >
                {title}
              </Link>
            ) : (
              <p className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--foreground)]">
                {title}
              </p>
            )}
            {entry.dish ? (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {entry.dish.prepTimeMinutes ? (
                  <p className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--muted-foreground)]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {entry.dish.prepTimeMinutes} min
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    setRatingTarget({
                      dishId: entry.dish!.id,
                      dishName: entry.dish!.name,
                      summary: entry.dish!.ratingSummary,
                    })
                  }
                  title={
                    entry.dish.ratingSummary.averageScore !== null
                      ? `Ocena Rodziny: ${formatPolishAverageScore(entry.dish.ratingSummary.averageScore)}/5 (${entry.dish.ratingSummary.ratingsCount}) — kliknij, aby ocenić`
                      : "Oceń tę potrawę"
                  }
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors",
                    entry.dish.ratingSummary.averageScore !== null
                      ? "bg-amber-50 text-amber-900 hover:bg-amber-100"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-amber-700",
                  )}
                >
                  <Star
                    className={cn(
                      "h-3 w-3 shrink-0",
                      entry.dish.ratingSummary.averageScore !== null
                        ? "fill-amber-400 text-amber-500"
                        : "text-stone-400",
                    )}
                    aria-hidden="true"
                  />
                  {entry.dish.ratingSummary.averageScore !== null
                    ? formatPolishAverageScore(entry.dish.ratingSummary.averageScore)
                    : "Oceń"}
                </button>
              </div>
            ) : (
              <p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                Wpis tymczasowy (bez zapisu w bazie)
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-1 pt-0.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
              <button
                type="button"
                aria-label="Zmniejsz porcje"
                onClick={() => handleChangeServings(entry, -1)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--card)] hover:text-[var(--foreground)]"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="min-w-9 text-center text-[11px] font-semibold tabular-nums text-[var(--foreground)]">
                {entry.servings} p.
              </span>
              <button
                type="button"
                aria-label="Zwiększ porcje"
                onClick={() => handleChangeServings(entry, 1)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--card)] hover:text-[var(--foreground)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-0.5">
              <EntryActionsMenu
                mealTitle={title}
                onMove={() => {
                  setStatusMessage(null);
                  setMoveState({ entry, initialTargetDate: null });
                }}
                onSwapFromDb={() => {
                  setStatusMessage(null);
                  setSwapDbEntry(entry);
                }}
                onRegenerateAi={() => {
                  setStatusMessage(null);
                  setRegenerateEntry(entry);
                }}
                onCopy={() => openCopyModal(entry)}
                onDelete={() => handleDeleteEntry(entry.id)}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderDayColumn(dateStr: string, columnClassName: string) {
    const dayEntries = entriesByDate.get(dateStr) ?? [];
    const isToday = dateStr === todayStr;
    const isDragTarget = dragOverDate === dateStr && draggedEntryId !== null;

    return (
      <div
        key={dateStr}
        onDragOver={(event) => handleDayDragOver(event, dateStr)}
        onDragLeave={(event) => handleDayDragLeave(event, dateStr)}
        onDrop={(event) => handleDayDrop(event, dateStr)}
        className={cn(
          "flex min-h-[290px] flex-col rounded-2xl border p-2.5 transition-all",
          isDragTarget
            ? "border-[var(--primary)] bg-[var(--accent)]/70 ring-2 ring-[var(--primary)]/35"
            : isToday
              ? "border-[var(--primary)]/50 bg-[var(--accent)]/40 shadow-[0_2px_10px_rgba(21,128,61,0.06)]"
              : "border-[var(--border)] bg-[var(--surface-subtle)]/70",
          columnClassName,
        )}
      >
        <div className="mb-2.5 flex items-center justify-between border-b border-[var(--border)]/80 pb-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-bold tracking-wide text-[var(--foreground)] uppercase">
                {getPolishWeekdayShort(dateStr)}
              </p>
              {isToday ? (
                <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  Dziś
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--muted-foreground)]">
              {formatPolishDayMonth(dateStr)}
            </p>
          </div>
          <button
            type="button"
            title="Dodaj posiłek tego dnia"
            aria-label={`Dodaj posiłek ${formatPolishDayMonth(dateStr)}`}
            onClick={() => openAddModal(dateStr)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--card)] hover:text-[var(--primary)] hover:shadow-2xs"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          {isLoadingWeek ? (
            <div className="space-y-2">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : dayEntries.length === 0 ? (
            <button
              type="button"
              onClick={() => openAddModal(dateStr)}
              className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] p-3 text-center text-[11px] font-medium text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/40 hover:bg-[var(--card)]/70 hover:text-[var(--primary)]"
            >
              <Plus className="h-4 w-4 opacity-70" aria-hidden="true" />
              <span>Dodaj posiłek</span>
            </button>
          ) : (
            dayEntries.map((entry) => renderEntryCard(entry, true))
          )}
        </div>
      </div>
    );
  }

  const currentWeekMonday = getMondayOfWeek(todayStr);
  const mobileEntries = entriesByDate.get(selectedMobileDate) ?? [];

  return (
    <div className="space-y-5">
      {/* Nagłówek i główne akcje */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Planer Posiłków
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Zaplanuj jadłospis Rodziny i wygeneruj listę zakupów jednym kliknięciem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ai"
            onClick={() => setAutoPlannerOpen(true)}
            className="flex-1 sm:flex-initial"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Zaplanuj z AI
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => openAddModal(selectedMobileDate)}
            className="flex-1 sm:flex-initial"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Dodaj posiłek
          </Button>
        </div>
      </div>

      {/* Kompaktowy pasek tygodnia + szybki skrót do listy zakupów */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-2.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-3.5">
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            disabled={isLoadingWeek}
            aria-label="Poprzedni tydzień"
            onClick={() => loadWeek(addDays(weekMonday, -7))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>

          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <span className="font-display text-sm font-bold text-[var(--foreground)] sm:text-base">
              {formatPolishWeekRange(weekMonday)}
            </span>
            {weekMonday !== currentWeekMonday ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 rounded-full px-2.5 text-[11px]"
                disabled={isLoadingWeek}
                onClick={() => loadWeek(currentWeekMonday)}
              >
                Dziś
              </Button>
            ) : (
              <Badge variant="success" className="text-[11px]">
                Bieżący
              </Badge>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            disabled={isLoadingWeek}
            aria-label="Następny tydzień"
            onClick={() => loadWeek(addDays(weekMonday, 7))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2 sm:border-t-0 sm:pt-0">
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium tabular-nums text-[var(--muted-foreground)]">
            {formatEntriesCountLabel(entries.length)}
          </span>
          <Link
            href={`/shopping?create=1&from=${encodeURIComponent(weekMonday)}&to=${encodeURIComponent(weekSunday)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-emerald-300 hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            Lista zakupów na tydzień
          </Link>
        </div>
      </div>

      {statusMessage ? (
        <Alert variant={statusMessage.type}>
          <AlertDescription>{statusMessage.text}</AlertDescription>
        </Alert>
      ) : null}

      {!autoPlannerOpen && autoPlanBgStatus ? (
        <Alert
          variant={
            autoPlanBgStatus.state === "FAILED"
              ? "destructive"
              : autoPlanBgStatus.state === "COMPLETED"
                ? "success"
                : "default"
          }
          className={
            autoPlanBgStatus.state === "PENDING"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : undefined
          }
        >
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {autoPlanBgStatus.state === "PENDING"
                ? "Auto-Planer AI generuje propozycję planu w tle..."
                : autoPlanBgStatus.state === "COMPLETED"
                  ? "Propozycja planu AI jest gotowa do przeglądu i zatwierdzenia."
                  : autoPlanBgStatus.error ??
                    "Nie udało się wygenerować planu tygodniowego w tle."}
            </span>
            <Button
              type="button"
              size="sm"
              variant={autoPlanBgStatus.state === "COMPLETED" ? "default" : "outline"}
              onClick={() => setAutoPlannerOpen(true)}
              className="self-start sm:self-auto"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {autoPlanBgStatus.state === "COMPLETED"
                ? "Otwórz szkic planu"
                : autoPlanBgStatus.state === "PENDING"
                  ? "Podgląd postępu"
                  : "Otwórz Auto-Planer"}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Widok Desktop XL: 7 szerokich kolumn */}
      <div className="hidden gap-3 xl:grid xl:grid-cols-7">
        {weekDates.map((dateStr) => renderDayColumn(dateStr, ""))}
      </div>

      {/* Widok Tablet / Mniejszy laptop (md–xl): płynny poziomy scroll ze snapowaniem */}
      <div className="hidden gap-3 overflow-x-auto pb-2 snap-x snap-mandatory md:flex xl:hidden">
        {weekDates.map((dateStr) =>
          renderDayColumn(dateStr, "w-[224px] shrink-0 snap-start"),
        )}
      </div>

      {/* Widok Mobile: poziomy pasek dni z kolorowymi kropkami slotów + widok dnia */}
      <div className="space-y-4 md:hidden">
        <div className="grid grid-cols-7 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-2xs">
          {weekDates.map((dateStr) => {
            const dayItems = entriesByDate.get(dateStr) ?? [];
            const isSelected = dateStr === selectedMobileDate;
            const isToday = dateStr === todayStr;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedMobileDate(dateStr)}
                className={cn(
                  "flex cursor-pointer flex-col items-center rounded-xl py-2 text-center transition-all active:scale-95",
                  isSelected
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                    : isToday
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                      : "text-[var(--foreground)] hover:bg-[var(--secondary)]",
                )}
              >
                <span className="text-[10px] font-semibold uppercase opacity-85">
                  {getPolishWeekdayShort(dateStr)}
                </span>
                <span className="mt-0.5 text-sm font-bold tabular-nums">
                  {dateStr.slice(8, 10)}
                </span>
                <div className="mt-1 flex h-1.5 items-center justify-center gap-0.5">
                  {dayItems.slice(0, 3).map((item) => (
                    <span
                      key={item.id}
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isSelected ? "bg-white/95" : MEAL_SLOT_THEME[item.slot].dotClass,
                      )}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <Card>
          <CardContent className="space-y-3.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-[var(--foreground)]">
                    {getPolishWeekdayName(selectedMobileDate)}
                  </h2>
                  {selectedMobileDate === todayStr ? (
                    <Badge variant="success" className="text-[10px]">
                      Dziś
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {formatPolishDayMonth(selectedMobileDate)} ·{" "}
                  {formatEntriesCountLabel(mobileEntries.length)}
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

            {isLoadingWeek ? (
              <div className="space-y-2.5">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : mobileEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/60 px-4 py-8 text-center">
                <CalendarPlus
                  className="h-7 w-7 text-[var(--muted-foreground)]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    Brak posiłków na ten dzień
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Dodaj własną potrawę albo wygeneruj plan dla całego tygodnia.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openAddModal(selectedMobileDate)}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Dodaj posiłek
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ai"
                    onClick={() => setAutoPlannerOpen(true)}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Zaplanuj z AI
                  </Button>
                </div>
              </div>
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
        {dishOptions.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              Domowa baza potraw jest jeszcze pusta. Możesz dodać pierwszą potrawę w Książce
              kucharskiej albo użyć przycisku „Zaplanuj z AI”.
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
                  const firstMatch = dishOptions.find((d) =>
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
                  const found = dishOptions.find((d) => d.id === nextId);
                  if (found) {
                    setAddServings(String(found.defaultServings));
                  }
                }}
              >
                {filteredAddDishes.map((dish) => (
                  <option key={dish.id} value={dish.id}>
                    {dish.name} ({DISH_CATEGORY_LABELS[dish.category]}
                    {dish.ratingSummary.averageScore !== null
                      ? ` · ★ ${formatPolishAverageScore(dish.ratingSummary.averageScore)}`
                      : ""}
                    )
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

              <div className="flex items-end pb-2">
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
            ? `Kopiujesz „${copyEntry.dish?.name ?? copyEntry.customTitle ?? "Posiłek"}”. Oznaczenie jako Dzień 2 pokazuje w kalendarzu, że posiłek jest gotowany razem z Dniem 1, a lista zakupów zsumuje porcje z obu dni.`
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
                Gotowanie na 2 dni (Dzień 2 z wczoraj)
              </Label>
              <p className="text-xs text-[var(--muted-foreground)]">
                Porcje obu dni zostaną zsumowane na liście zakupów obejmującej Dzień 1 (sam Dzień 2 bez Dnia 1 w zakresie zostanie pominięty).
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
        todayStr={todayStr}
        currentEntries={currentWeekScheduledSlots}
        dishes={dishOptions}
        familyPreferences={familyPreferences}
        onBackgroundStatusChange={setAutoPlanBgStatus}
        onCommitted={async (msg) => {
          setStatusMessage({ type: "success", text: msg });
          await loadWeek(weekMonday);
        }}
      />

      {/* Modal szybkiej oceny potrawy z kalendarza */}
      <DishRatingDialog
        open={ratingTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRatingTarget(null);
          }
        }}
        dishId={ratingTarget?.dishId ?? null}
        dishName={ratingTarget?.dishName ?? ""}
        initialSummary={
          ratingTarget?.summary ?? {
            averageScore: null,
            ratingsCount: 0,
            myScore: null,
          }
        }
        currentUserId={currentUserId}
        onRated={handleDishRated}
      />

      {/* Modal przenoszenia / zamiany miejscami posiłku */}
      <MoveEntryDialog
        entry={moveState?.entry ?? null}
        initialTargetDate={moveState?.initialTargetDate ?? null}
        weekDates={weekDates}
        allWeekEntries={entries}
        onClose={() => setMoveState(null)}
        onMoved={({ updatedEntries, message }) => {
          mergeUpdatedEntries(updatedEntries);
          setStatusMessage({ type: "success", text: message });
        }}
      />

      {/* Modal zamiany potrawy z domowej bazy */}
      <SwapDishFromDbDialog
        entry={swapDbEntry}
        allWeekEntries={entries}
        dishes={dishOptions}
        onClose={() => setSwapDbEntry(null)}
        onSwapped={({ updatedEntries, message }) => {
          mergeUpdatedEntries(updatedEntries);
          setStatusMessage({ type: "success", text: message });
        }}
        onOpenRegenerateAi={(target) => {
          setRegenerateEntry(target);
        }}
      />

      {/* Modal ponownej generacji pojedynczego wpisu przez AI */}
      <RegenerateEntryDialog
        entry={regenerateEntry}
        allWeekEntries={entries}
        dishes={dishOptions}
        familyPreferences={familyPreferences}
        onClose={() => setRegenerateEntry(null)}
        onApplied={({ updatedEntries, createdDish, message }) => {
          appendCreatedDish(createdDish);
          mergeUpdatedEntries(updatedEntries);
          setStatusMessage({ type: "success", text: message });
        }}
      />
    </div>
  );
}
