"use client";

import * as React from "react";
import type { IngredientUnit, ShoppingCategory } from "@prisma/client";
import {
  CalendarRange,
  Check,
  Plus,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { addDays, formatPolishDayMonth } from "@/lib/date-utils";
import {
  INGREDIENT_UNIT_LABELS,
  SHOPPING_CATEGORY_LABELS,
  SHOPPING_CATEGORY_ORDER,
} from "@/lib/labels";
import { SHOPPING_CATEGORY_THEME } from "@/lib/ui-theme";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";

export interface ShoppingListItemDto {
  id: string;
  name: string;
  amount: number | null;
  unit: IngredientUnit | null;
  shoppingCategory: ShoppingCategory;
  checked: boolean;
  isManual: boolean;
}

export interface ShoppingListDto {
  id: string;
  title: string;
  dateFrom: string | null;
  dateTo: string | null;
  createdAt: string;
  items: ShoppingListItemDto[];
}

interface ShoppingClientProps {
  initialLists: ShoppingListDto[];
  todayStr: string;
  initialFrom?: string;
  initialTo?: string;
  openGeneratorInitially?: boolean;
}

export function ShoppingClient({
  initialLists,
  todayStr,
  initialFrom,
  initialTo,
  openGeneratorInitially = false,
}: ShoppingClientProps) {
  const [lists, setLists] = React.useState<ShoppingListDto[]>(initialLists);
  const [activeListId, setActiveListId] = React.useState<string>(
    initialLists[0]?.id ?? "",
  );

  const [generatorOpen, setGeneratorOpen] = React.useState(openGeneratorInitially);
  const [dateFrom, setDateFrom] = React.useState(initialFrom ?? todayStr);
  const [dateTo, setDateTo] = React.useState(
    () => initialTo ?? addDays(initialFrom ?? todayStr, 6),
  );
  const [customTitle, setCustomTitle] = React.useState("");
  const [isGenerating, setIsGenerating] = React.useState(false);

  const [storeMode, setStoreMode] = React.useState(false);
  const [hideCheckedInStoreMode, setHideCheckedInStoreMode] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);

  const [manualName, setManualName] = React.useState("");
  const [manualAmount, setManualAmount] = React.useState("");
  const [manualUnit, setManualUnit] = React.useState<string>("");
  const [manualCategory, setManualCategory] =
    React.useState<ShoppingCategory>("OTHER");
  const [showManualDetails, setShowManualDetails] = React.useState(false);
  const [isAddingManual, setIsAddingManual] = React.useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [isDeletingList, setIsDeletingList] = React.useState(false);
  const [isClearingChecked, setIsClearingChecked] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const activeList = React.useMemo(
    () => lists.find((list) => list.id === activeListId) ?? null,
    [lists, activeListId],
  );

  const refreshActiveList = React.useCallback(async () => {
    if (!activeListId) {
      return;
    }
    setIsSyncing(true);
    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeListId)}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as { list?: ShoppingListDto };
      if (!data.list) {
        return;
      }
      setLists((prev) =>
        prev.map((item) => (item.id === data.list?.id ? data.list : item)),
      );
    } catch {
      // Ignore transient network errors during background polling
    } finally {
      setIsSyncing(false);
    }
  }, [activeListId]);

  // Synchronize checked state across family devices
  React.useEffect(() => {
    if (!activeListId) {
      return;
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshActiveList();
      }
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshActiveList();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [activeListId, refreshActiveList]);

  async function generateList(fromStr: string, toStr: string, titleOverride?: string) {
    setError(null);
    setSuccessMessage(null);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/shopping-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateFrom: fromStr,
          dateTo: toStr,
          title: (titleOverride ?? customTitle).trim(),
        }),
      });

      const data = (await response.json()) as {
        list?: ShoppingListDto;
        error?: string;
      };
      if (!response.ok || !data.list) {
        setError(data.error ?? "Nie udało się wygenerować listy zakupów.");
        return;
      }

      setLists((prev) => [data.list as ShoppingListDto, ...prev]);
      setActiveListId(data.list.id);
      setCustomTitle("");
      setGeneratorOpen(false);
      setSuccessMessage(
        data.list.items.length > 0
          ? `Utworzono listę „${data.list.title}” (${data.list.items.length} produktów).`
          : `Utworzono pustą listę „${data.list.title}” (brak zaplanowanych potraw ze składnikami w tym zakresie).`,
      );
    } catch {
      setError("Błąd połączenia z serwerem podczas generowania listy.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleQuickPreset(days: 3 | 7) {
    const endStr = addDays(todayStr, days - 1);
    setDateFrom(todayStr);
    setDateTo(endStr);
    await generateList(
      todayStr,
      endStr,
      `Zakupy na ${days} dni (${formatPolishDayMonth(todayStr)} – ${formatPolishDayMonth(endStr)})`,
    );
  }

  async function handleCustomGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await generateList(dateFrom, dateTo);
  }

  async function handleToggleItem(item: ShoppingListItemDto) {
    if (!activeList) {
      return;
    }

    const nextChecked = !item.checked;
    setLists((prev) =>
      prev.map((list) =>
        list.id === activeList.id
          ? {
              ...list,
              items: list.items.map((it) =>
                it.id === item.id ? { ...it, checked: nextChecked } : it,
              ),
            }
          : list,
      ),
    );

    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeList.id)}/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checked: nextChecked }),
        },
      );
      if (!response.ok) {
        await refreshActiveList();
      }
    } catch {
      await refreshActiveList();
    }
  }

  async function handleAddManualItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeList || !manualName.trim()) {
      return;
    }

    setError(null);
    setIsAddingManual(true);

    let parsedAmount: number | null = null;
    if (manualAmount.trim()) {
      const val = Number.parseFloat(manualAmount.replace(",", "."));
      if (!Number.isFinite(val) || val <= 0) {
        setError("Podaj prawidłową ilość produktu (> 0) lub zostaw pole puste.");
        setIsAddingManual(false);
        return;
      }
      parsedAmount = val;
    }

    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeList.id)}/items`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: manualName.trim(),
            amount: parsedAmount,
            unit: manualUnit || null,
            shoppingCategory: manualCategory,
          }),
        },
      );
      const data = (await response.json()) as {
        item?: ShoppingListItemDto;
        error?: string;
      };
      if (!response.ok || !data.item) {
        setError(data.error ?? "Nie udało się dodać produktu.");
        return;
      }

      setLists((prev) =>
        prev.map((list) =>
          list.id === activeList.id
            ? { ...list, items: [...list.items, data.item as ShoppingListItemDto] }
            : list,
        ),
      );
      setManualName("");
      setManualAmount("");
      setManualUnit("");
    } catch {
      setError("Błąd połączenia z serwerem.");
    } finally {
      setIsAddingManual(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    if (!activeList) {
      return;
    }

    const previousItems = activeList.items;
    setLists((prev) =>
      prev.map((list) =>
        list.id === activeList.id
          ? { ...list, items: list.items.filter((it) => it.id !== itemId) }
          : list,
      ),
    );

    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeList.id)}/items/${encodeURIComponent(itemId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        setLists((prev) =>
          prev.map((list) =>
            list.id === activeList.id ? { ...list, items: previousItems } : list,
          ),
        );
      }
    } catch {
      setLists((prev) =>
        prev.map((list) =>
          list.id === activeList.id ? { ...list, items: previousItems } : list,
        ),
      );
    }
  }

  async function handleClearChecked() {
    if (!activeList) {
      return;
    }
    setError(null);
    setIsClearingChecked(true);

    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeList.id)}/clear-checked`,
        { method: "POST" },
      );
      if (!response.ok) {
        setError("Nie udało się wyczyścić kupionych produktów.");
        return;
      }
      setLists((prev) =>
        prev.map((list) =>
          list.id === activeList.id
            ? { ...list, items: list.items.filter((it) => !it.checked) }
            : list,
        ),
      );
    } catch {
      setError("Błąd połączenia z serwerem.");
    } finally {
      setIsClearingChecked(false);
    }
  }

  async function handleDeleteActiveList() {
    if (!activeList) {
      return;
    }
    setError(null);
    setIsDeletingList(true);

    try {
      const response = await fetch(
        `/api/shopping-lists/${encodeURIComponent(activeList.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        setError("Nie udało się usunąć listy zakupów.");
        setDeleteDialogOpen(false);
        return;
      }

      const remaining = lists.filter((list) => list.id !== activeList.id);
      setLists(remaining);
      setActiveListId(remaining[0]?.id ?? "");
      setDeleteDialogOpen(false);
    } catch {
      setError("Błąd połączenia z serwerem.");
      setDeleteDialogOpen(false);
    } finally {
      setIsDeletingList(false);
    }
  }

  const groupedItems = React.useMemo(() => {
    if (!activeList) {
      return [];
    }

    return SHOPPING_CATEGORY_ORDER.map((category) => {
      const itemsInCategory = activeList.items.filter(
        (item) =>
          item.shoppingCategory === category &&
          !(storeMode && hideCheckedInStoreMode && item.checked),
      );
      itemsInCategory.sort((a, b) => {
        if (a.checked !== b.checked) {
          return a.checked ? 1 : -1;
        }
        return a.name.localeCompare(b.name, "pl");
      });
      return { category, items: itemsInCategory };
    }).filter((group) => group.items.length > 0);
  }, [activeList, storeMode, hideCheckedInStoreMode]);

  const totalCount = activeList?.items.length ?? 0;
  const checkedCount = activeList?.items.filter((i) => i.checked).length ?? 0;
  const progressPercent =
    totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Nagłówek i główne akcje */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Inteligentna Lista Zakupów
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            {storeMode
              ? "Tryb Sklepu aktywny — większe kafelki i synchronizacja z rodziną na żywo."
              : "Automatyczna agregacja składników z kalendarza i wspólne zakupy na żywo."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!storeMode ? (
            <Button
              type="button"
              onClick={() => {
                setError(null);
                setGeneratorOpen(true);
              }}
              className="flex-1 sm:flex-initial"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nowa lista z planu
            </Button>
          ) : null}

          {activeList ? (
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3.5 py-2 transition-colors",
                storeMode
                  ? "border-emerald-300 bg-[var(--accent)] shadow-xs"
                  : "border-[var(--border)] bg-[var(--card)]",
              )}
            >
              <ShoppingBag
                className={cn(
                  "h-4 w-4",
                  storeMode ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]",
                )}
                aria-hidden="true"
              />
              <Label
                htmlFor="store-mode-switch"
                className="cursor-pointer text-sm font-semibold"
              >
                Tryb Sklepu
              </Label>
              <Switch
                id="store-mode-switch"
                checked={storeMode}
                onCheckedChange={setStoreMode}
              />
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {successMessage ? (
        <Alert variant="success">
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      ) : null}

      {/* Aktywna lista lub stan pusty */}
      {lists.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--primary)] ring-1 ring-emerald-200/70">
              <ShoppingCart className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-xl font-bold text-[var(--foreground)]">
                Brak utworzonych list zakupów
              </p>
              <p className="max-w-md text-sm text-[var(--muted-foreground)]">
                Wygeneruj pierwszą listę na podstawie zaplanowanych posiłków — składniki zostaną
                automatycznie zsumowane i przeliczone (g→kg, ml→l).
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                disabled={isGenerating}
                onClick={() => handleQuickPreset(3)}
              >
                <Sparkles className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                Najbliższe 3 dni
              </Button>
              <Button
                type="button"
                disabled={isGenerating}
                onClick={() => handleQuickPreset(7)}
              >
                <CalendarRange className="h-4 w-4" aria-hidden="true" />
                Najbliższe 7 dni
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGeneratorOpen(true)}
              >
                Własny zakres
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : activeList ? (
        <div className="space-y-4">
          {/* Pasek aktywnej listy + pasek postępu */}
          <Card>
            <CardContent className="space-y-3.5 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                  <Select
                    aria-label="Wybierz aktywną listę zakupów"
                    value={activeList.id}
                    onChange={(event) => setActiveListId(event.target.value)}
                    className="font-semibold sm:max-w-xs"
                  >
                    {lists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.title} ({list.items.filter((i) => i.checked).length}/
                        {list.items.length})
                      </option>
                    ))}
                  </Select>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
                    <button
                      type="button"
                      onClick={() => void refreshActiveList()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
                      title="Odśwież stan z bazy"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin text-[var(--primary)]" : ""}`}
                        aria-hidden="true"
                      />
                      Synchronizacja na żywo
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {storeMode ? (
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5">
                      <Switch
                        id="hide-checked-switch"
                        checked={hideCheckedInStoreMode}
                        onCheckedChange={setHideCheckedInStoreMode}
                      />
                      <Label htmlFor="hide-checked-switch" className="cursor-pointer text-xs font-medium">
                        Ukryj kupione
                      </Label>
                    </div>
                  ) : (
                    <>
                      {checkedCount > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isClearingChecked}
                          onClick={handleClearChecked}
                        >
                          Wyczyść kupione
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleteDialogOpen(true)}
                      >
                        <Trash2
                          className="h-4 w-4 text-[var(--destructive)]"
                          aria-hidden="true"
                        />
                        Usuń listę
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Pasek postępu */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--muted-foreground)]">
                    Postęp zakupów
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--foreground)]">
                    Kupiono {checkedCount} z {totalCount} ({progressPercent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      progressPercent === 100 && totalCount > 0
                        ? "bg-emerald-500"
                        : "bg-[var(--primary)]",
                    )}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Kompaktowe ręczne dopisywanie produktów (ukryte w Trybie Sklepu) */}
          {!storeMode ? (
            <Card>
              <CardContent className="p-3.5 sm:p-4">
                <form onSubmit={handleAddManualItem} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <Input
                        aria-label="Nazwa produktu spoza planu"
                        required
                        maxLength={120}
                        value={manualName}
                        onChange={(event) => setManualName(event.target.value)}
                        placeholder="Dopisz produkt spoza planu (np. ręcznik papierowy)..."
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-11 px-3"
                        onClick={() => setShowManualDetails((prev) => !prev)}
                        aria-expanded={showManualDetails}
                      >
                        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                        <span>Szczegóły</span>
                      </Button>
                      <Button
                        type="submit"
                        disabled={isAddingManual}
                        className="h-11 shrink-0"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Dodaj
                      </Button>
                    </div>
                  </div>

                  {showManualDetails ? (
                    <div className="grid gap-2.5 border-t border-[var(--border)]/70 pt-3 sm:grid-cols-3">
                      <Input
                        aria-label="Ilość (opcjonalnie)"
                        type="number"
                        step="any"
                        min="0.01"
                        value={manualAmount}
                        onChange={(event) => setManualAmount(event.target.value)}
                        placeholder="Ilość (opcjonalnie)"
                      />
                      <Select
                        aria-label="Jednostka (opcjonalnie)"
                        value={manualUnit}
                        onChange={(event) => setManualUnit(event.target.value)}
                      >
                        <option value="">Bez jednostki</option>
                        {(Object.keys(INGREDIENT_UNIT_LABELS) as IngredientUnit[]).map((u) => (
                          <option key={u} value={u}>
                            {INGREDIENT_UNIT_LABELS[u]}
                          </option>
                        ))}
                      </Select>
                      <Select
                        aria-label="Dział sklepowy"
                        value={manualCategory}
                        onChange={(event) =>
                          setManualCategory(event.target.value as ShoppingCategory)
                        }
                      >
                        {SHOPPING_CATEGORY_ORDER.map((cat) => (
                          <option key={cat} value={cat}>
                            {SHOPPING_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : null}
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* Pozycje pogrupowane po działach */}
          {groupedItems.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--muted-foreground)]">
                {totalCount === 0
                  ? "Ta lista jest pusta. Dopisz produkty ręcznie lub wygeneruj nową listę z zaplanowanego tygodnia."
                  : "Wszystkie produkty z tej listy zostały już kupione!"}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {groupedItems.map((group) => {
                const catTheme = SHOPPING_CATEGORY_THEME[group.category];
                const CatIcon = catTheme.icon;
                const remainingInGroup = group.items.filter((i) => !i.checked).length;

                return (
                  <Card key={group.category} className="overflow-hidden">
                    <CardHeader className={cn("py-3.5", catTheme.headerTintClass)}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                              catTheme.iconWrapClass,
                            )}
                          >
                            <CatIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <CardTitle className="text-base font-bold">
                            {SHOPPING_CATEGORY_LABELS[group.category]}
                          </CardTitle>
                        </div>
                        <Badge variant="outline" className="tabular-nums">
                          {remainingInGroup}/{group.items.length}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-1.5 p-3.5 sm:p-4">
                      {group.items.map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 transition-all duration-150",
                            storeMode ? "min-h-[56px] py-2.5" : "min-h-[48px] py-2",
                            item.checked
                              ? "border-[var(--border)]/60 bg-[var(--surface-subtle)]/80 opacity-60"
                              : "border-[var(--border)] bg-[var(--card)] hover:border-stone-300",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleItem(item)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex shrink-0 items-center justify-center rounded-lg border-2 transition-colors",
                                storeMode ? "h-7 w-7" : "h-5 w-5",
                                item.checked
                                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                                  : "border-stone-400 bg-white",
                              )}
                            >
                              {item.checked ? (
                                <Check
                                  className={storeMode ? "h-4 w-4" : "h-3.5 w-3.5"}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </span>

                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "truncate font-medium",
                                  storeMode ? "text-base" : "text-sm",
                                  item.checked
                                    ? "text-[var(--muted-foreground)] line-through"
                                    : "text-[var(--foreground)]",
                                )}
                              >
                                {item.name}
                              </p>
                              {item.isManual ? (
                                <span className="text-[10px] font-medium text-[var(--muted-foreground)]">
                                  Dopisano ręcznie
                                </span>
                              ) : null}
                            </div>

                            {item.amount !== null ? (
                              <span
                                className={cn(
                                  "shrink-0 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 font-semibold tabular-nums text-[var(--foreground)]",
                                  storeMode ? "text-sm" : "text-xs",
                                )}
                              >
                                {item.amount}{" "}
                                {item.unit ? INGREDIENT_UNIT_LABELS[item.unit] : ""}
                              </span>
                            ) : null}
                          </button>

                          {!storeMode ? (
                            <button
                              type="button"
                              aria-label={`Usuń ${item.name}`}
                              onClick={() => handleDeleteItem(item.id)}
                              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-red-50 hover:text-[var(--destructive)]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Modal generatora listy z kalendarza */}
      <Dialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        title="Nowa lista zakupów z planu"
        description="Składniki są automatycznie skalowane do porcji, sumowane i przeliczane (g→kg, ml→l). Dla dań na 2 dni sumowane są porcje z obu dni, gdy Dzień 1 mieści się w zakresie (sam Dzień 2 z poprzedniego zakresu jest pomijany)."
        className="sm:max-w-xl"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Szybki wybór
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleQuickPreset(3)}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-3.5 text-left transition-colors hover:border-emerald-300 hover:bg-[var(--accent)] disabled:opacity-50"
              >
                <span className="text-sm font-bold text-[var(--foreground)]">
                  Najbliższe 3 dni
                </span>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {formatPolishDayMonth(todayStr)} – {formatPolishDayMonth(addDays(todayStr, 2))}
                </span>
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleQuickPreset(7)}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-3.5 text-left transition-colors hover:border-emerald-300 hover:bg-[var(--accent)] disabled:opacity-50"
              >
                <span className="text-sm font-bold text-[var(--foreground)]">
                  Najbliższe 7 dni
                </span>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {formatPolishDayMonth(todayStr)} – {formatPolishDayMonth(addDays(todayStr, 6))}
                </span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleCustomGenerate}
            className="space-y-4 border-t border-[var(--border)] pt-4"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Lub własny zakres dat
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="shop-date-from">Od dnia</Label>
                <Input
                  id="shop-date-from"
                  type="date"
                  required
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shop-date-to">Do dnia</Label>
                <Input
                  id="shop-date-to"
                  type="date"
                  required
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shop-custom-title">Nazwa listy (opcjonalnie)</Label>
              <Input
                id="shop-custom-title"
                maxLength={120}
                value={customTitle}
                onChange={(event) => setCustomTitle(event.target.value)}
                placeholder="Np. Zakupy weekendowe"
              />
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGeneratorOpen(false)}
              >
                Anuluj
              </Button>
              <Button type="submit" disabled={isGenerating}>
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                {isGenerating ? "Generowanie..." : "Generuj listę"}
              </Button>
            </div>
          </form>
        </div>
      </Dialog>

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Usunąć listę zakupów?"
        description={
          activeList
            ? `Czy na pewno chcesz usunąć listę „${activeList.title}”?`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
            Anuluj
          </Button>
          <Button
            variant="destructive"
            disabled={isDeletingList}
            onClick={handleDeleteActiveList}
          >
            {isDeletingList ? "Usuwanie..." : "Usuń listę"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
