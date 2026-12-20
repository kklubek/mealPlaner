"use client";

import * as React from "react";
import type { MealSlot } from "@prisma/client";
import { ArrowRightLeft, Plus } from "lucide-react";
import {
  formatPolishDayMonth,
  getPolishWeekdayShort,
} from "@/lib/date-utils";
import { MEAL_SLOT_LABELS, MEAL_SLOT_ORDER } from "@/lib/labels";
import {
  computeMovedPairedLeftoverDate,
  findPairedLeftoverEntry,
  findSwapCandidateInSlot,
  normalizeEntryDateString,
} from "@/lib/meal-plan-operations";
import { cn } from "@/lib/utils";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { MealPlanEntryDto } from "@/components/plan/types";

interface MoveEntryDialogProps {
  entry: MealPlanEntryDto | null;
  initialTargetDate?: string | null;
  weekDates: readonly string[];
  allWeekEntries: readonly MealPlanEntryDto[];
  onClose: () => void;
  onMoved: (args: {
    updatedEntries: MealPlanEntryDto[];
    message: string;
  }) => void;
}

export function MoveEntryDialog({
  entry,
  initialTargetDate,
  weekDates,
  allWeekEntries,
  onClose,
  onMoved,
}: MoveEntryDialogProps) {
  const [targetDate, setTargetDate] = React.useState("");
  const [targetSlot, setTargetSlot] = React.useState<MealSlot>("MAIN");
  const [movePairedLeftover, setMovePairedLeftover] = React.useState(true);
  const [collisionMode, setCollisionMode] = React.useState<"SWAP" | "ADD">(
    "SWAP",
  );
  const [keepLeftover, setKeepLeftover] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!entry) {
      return;
    }
    const sourceDate = normalizeEntryDateString(entry.date);
    setTargetDate(initialTargetDate || sourceDate);
    setTargetSlot(entry.slot);
    setMovePairedLeftover(true);
    setCollisionMode("SWAP");
    setKeepLeftover(entry.isLeftover);
    setError(null);
  }, [entry, initialTargetDate]);

  const pairedEntry = React.useMemo(() => {
    if (!entry) {
      return null;
    }
    return findPairedLeftoverEntry(entry, allWeekEntries);
  }, [entry, allWeekEntries]);

  const swapCandidate = React.useMemo(() => {
    if (!entry || !targetDate) {
      return null;
    }
    const sourceDate = normalizeEntryDateString(entry.date);
    if (targetDate === sourceDate && targetSlot === entry.slot) {
      return null;
    }
    const excludeIds = pairedEntry ? new Set([pairedEntry.id]) : undefined;
    return findSwapCandidateInSlot(
      entry.id,
      targetDate,
      targetSlot,
      allWeekEntries,
      excludeIds,
    );
  }, [entry, targetDate, targetSlot, allWeekEntries, pairedEntry]);

  const entryTitle = entry?.dish?.name ?? entry?.customTitle ?? "Posiłek";
  const swapCandidateTitle =
    swapCandidate?.dish?.name ?? swapCandidate?.customTitle ?? "Posiłek";
  const sourceDate = entry ? normalizeEntryDateString(entry.date) : "";
  const isUnchanged =
    entry !== null &&
    targetDate === sourceDate &&
    targetSlot === entry.slot &&
    (!entry.isLeftover || keepLeftover === entry.isLeftover);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || !targetDate) {
      return;
    }
    if (isUnchanged) {
      onClose();
      return;
    }

    setIsSaving(true);
    setError(null);

    const shouldSwap = swapCandidate !== null && collisionMode === "SWAP";

    try {
      const response = await fetch(
        `/api/meal-plans/${encodeURIComponent(entry.id)}/move`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetDate,
            targetSlot,
            movePairedLeftover: pairedEntry ? movePairedLeftover : false,
            swapWithEntryId: shouldSwap ? swapCandidate.id : null,
            ...(entry.isLeftover ? { isLeftover: keepLeftover } : {}),
          }),
        },
      );

      const data = (await response.json().catch(() => null)) as {
        entries?: MealPlanEntryDto[];
        error?: string;
      } | null;

      if (!response.ok || !data?.entries) {
        setError(data?.error ?? "Nie udało się przenieść posiłku.");
        return;
      }

      const dayLabel = formatPolishDayMonth(targetDate);
      const message = shouldSwap
        ? `Zamieniono miejscami „${entryTitle}” z „${swapCandidateTitle}”.`
        : pairedEntry && movePairedLeftover
          ? `Przeniesiono „${entryTitle}” (razem z Dniem 2) na ${dayLabel}.`
          : `Przeniesiono „${entryTitle}” na ${dayLabel}.`;

      onMoved({
        updatedEntries: data.entries,
        message,
      });
      onClose();
    } catch {
      setError("Błąd połączenia z serwerem podczas przenoszenia posiłku.");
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
      title="Przenieś posiłek"
      description={
        entry
          ? `„${entryTitle}” (${formatPolishDayMonth(sourceDate)} · ${MEAL_SLOT_LABELS[entry.slot]})`
          : undefined
      }
    >
      {entry ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label className="text-xs">Szybki wybór dnia (ten tydzień)</Label>
            <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
              {weekDates.map((dateStr) => {
                const count = allWeekEntries.filter(
                  (item) => normalizeEntryDateString(item.date) === dateStr,
                ).length;
                const isSelected = dateStr === targetDate;
                const isCurrent = dateStr === sourceDate;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setTargetDate(dateStr)}
                    className={cn(
                      "flex cursor-pointer flex-col items-center rounded-lg py-1.5 text-center transition-colors",
                      isSelected
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                        : isCurrent
                          ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                          : "text-[var(--foreground)] hover:bg-[var(--card)]",
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase opacity-85">
                      {getPolishWeekdayShort(dateStr)}
                    </span>
                    <span className="text-xs font-bold tabular-nums">
                      {dateStr.slice(8, 10)}
                    </span>
                    <span className="text-[9px] tabular-nums opacity-80">
                      {count > 0 ? `${count} poz.` : "wolny"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="move-target-date">Data docelowa</Label>
              <Input
                id="move-target-date"
                type="date"
                required
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="move-target-slot">Docelowy slot</Label>
              <Select
                id="move-target-slot"
                value={targetSlot}
                onChange={(event) =>
                  setTargetSlot(event.target.value as MealSlot)
                }
              >
                {MEAL_SLOT_ORDER.map((slot) => (
                  <option key={slot} value={slot}>
                    {MEAL_SLOT_LABELS[slot]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {swapCandidate ? (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-xs font-medium text-amber-950">
                W tym dniu i slocie jest już zaplanowana potrawa:{" "}
                <span className="font-semibold">„{swapCandidateTitle}”</span>.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCollisionMode("SWAP")}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors",
                    collisionMode === "SWAP"
                      ? "border-[var(--primary)] bg-[var(--card)] text-[var(--primary)] shadow-2xs"
                      : "border-amber-200/80 bg-transparent text-amber-900 hover:bg-amber-100/60",
                  )}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Zamień miejscami
                </button>
                <button
                  type="button"
                  onClick={() => setCollisionMode("ADD")}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors",
                    collisionMode === "ADD"
                      ? "border-[var(--primary)] bg-[var(--card)] text-[var(--primary)] shadow-2xs"
                      : "border-amber-200/80 bg-transparent text-amber-900 hover:bg-amber-100/60",
                  )}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Dodaj obok
                </button>
              </div>
            </div>
          ) : null}

          {pairedEntry ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="move-paired-leftover"
                  className="text-sm font-medium"
                >
                  Przenieś razem z powiązanym Dniem 2
                </Label>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Dzień 2 ({formatPolishDayMonth(pairedEntry.date)}) zostanie
                  przesunięty na{" "}
                  {targetDate
                    ? formatPolishDayMonth(
                        computeMovedPairedLeftoverDate(targetDate),
                      )
                    : "kolejny dzień"}
                  .
                </p>
              </div>
              <Switch
                id="move-paired-leftover"
                checked={movePairedLeftover}
                onCheckedChange={setMovePairedLeftover}
              />
            </div>
          ) : null}

          {entry.isLeftover ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="move-keep-leftover"
                  className="text-sm font-medium"
                >
                  Zachowaj oznaczenie „Dzień 2”
                </Label>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Gdy włączone, wpis pozostaje oznaczony jako odgrzewany Dzień 2
                  (na liście zakupów zliczany razem z Dniem 1).
                </p>
              </div>
              <Switch
                id="move-keep-leftover"
                checked={keepLeftover}
                onCheckedChange={setKeepLeftover}
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Anuluj
            </Button>
            <Button type="submit" disabled={isSaving || !targetDate}>
              {isSaving
                ? "Przenoszenie..."
                : swapCandidate && collisionMode === "SWAP"
                  ? "Zamień miejscami"
                  : "Przenieś posiłek"}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
