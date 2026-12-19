"use client";

import * as React from "react";
import type { DishCategory, MealSlot } from "@prisma/client";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { dedupeTitles } from "@/lib/ai/meal-plan-diversity";
import {
  isVegetarianOrVeganDiets,
  resolveSlotProteinConstraint,
  type DesiredProteinType,
  type DietValue,
  type FamilyDietaryPreferences,
  type FishPreference,
  type MeatType,
  type ProteinType,
} from "@/lib/ai/meal-plan-protein";
import {
  MIN_RATING_THRESHOLD_OPTIONS,
  type MinRatingThreshold,
} from "@/lib/dish-ratings";
import {
  formatPolishDayMonth,
  getPolishWeekdayName,
} from "@/lib/date-utils";
import {
  DESIRED_PROTEIN_OPTIONS,
  DIET_OPTIONS,
  DISH_CATEGORY_LABELS,
  FISH_PREFERENCE_OPTIONS,
  INGREDIENT_UNIT_LABELS,
  MEAL_SLOT_LABELS,
  MEAT_PERCENT_PRESETS,
  PROTEIN_TYPE_LABELS,
} from "@/lib/labels";
import {
  findPairedLeftoverEntry,
  normalizeEntryDateString,
} from "@/lib/meal-plan-operations";
import { MEAL_SLOT_THEME, PROTEIN_TYPE_BADGE_CLASS } from "@/lib/ui-theme";
import { cn } from "@/lib/utils";
import { MeatTypesSelector } from "@/components/shared/meat-types-selector";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type {
  DishOptionDto,
  DraftNewDishDto,
  MealPlanEntryDto,
} from "@/components/plan/types";

type PlanSourceMode = "DB_ONLY" | "MIXED" | "AI_ONLY";

interface RegeneratedProposalDto {
  date: string;
  slot: MealSlot;
  sourceType: "FROM_DB" | "AI_NEW";
  dishId: string | null;
  dishName: string;
  dishCategory: DishCategory;
  proteinType: ProteinType;
  servings: number;
  isLeftover: boolean;
  notes: string | null;
  newDish: DraftNewDishDto | null;
}

interface RegenerateEntryDialogProps {
  entry: MealPlanEntryDto | null;
  allWeekEntries: readonly MealPlanEntryDto[];
  dishes: readonly DishOptionDto[];
  familyPreferences: FamilyDietaryPreferences;
  onClose: () => void;
  onApplied: (args: {
    updatedEntries: MealPlanEntryDto[];
    createdDish: DishOptionDto | null;
    message: string;
  }) => void;
}

export function RegenerateEntryDialog({
  entry,
  allWeekEntries,
  dishes,
  familyPreferences,
  onClose,
  onApplied,
}: RegenerateEntryDialogProps) {
  const [step, setStep] = React.useState<"config" | "preview">("config");
  const [source, setSource] = React.useState<PlanSourceMode>(
    dishes.length > 0 ? "MIXED" : "AI_ONLY",
  );
  const [desiredProteinType, setDesiredProteinType] =
    React.useState<DesiredProteinType>("ANY");
  const [notes, setNotes] = React.useState("");
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  const [cuisine, setCuisine] = React.useState("");
  const [diets, setDiets] = React.useState<DietValue[]>(
    familyPreferences.defaultDiets,
  );
  const [meatPercent, setMeatPercent] = React.useState(
    familyPreferences.defaultMeatPercent,
  );
  const [fishPreference, setFishPreference] = React.useState<FishPreference>(
    familyPreferences.defaultFishPreference,
  );
  const [allowedMeatTypes, setAllowedMeatTypes] = React.useState<MeatType[]>(
    familyPreferences.defaultAllowedMeatTypes,
  );
  const [meatlessFriday, setMeatlessFriday] = React.useState(
    familyPreferences.defaultMeatlessOrFishFriday,
  );
  const [avoidLast14Days, setAvoidLast14Days] = React.useState(true);
  const [skipLowRated, setSkipLowRated] = React.useState(false);
  const [minRatingThreshold, setMinRatingThreshold] =
    React.useState<MinRatingThreshold>(3);

  const [excludedTitles, setExcludedTitles] = React.useState<string[]>([]);
  const [proposal, setProposal] = React.useState<RegeneratedProposalDto | null>(
    null,
  );
  const [serverPairedInfo, setServerPairedInfo] = React.useState<{
    id: string;
    date: string;
  } | null>(null);
  const [usedModel, setUsedModel] = React.useState<string | null>(null);

  const [saveNewDishToLibrary, setSaveNewDishToLibrary] = React.useState(true);
  const [updatePairedLeftover, setUpdatePairedLeftover] = React.useState(true);

  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isApplying, setIsApplying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!entry) {
      return;
    }
    setStep("config");
    setSource(dishes.length > 0 ? "MIXED" : "AI_ONLY");
    setDesiredProteinType("ANY");
    setNotes("");
    setShowAdvanced(false);
    setCuisine("");
    setDiets(familyPreferences.defaultDiets);
    setMeatPercent(familyPreferences.defaultMeatPercent);
    setFishPreference(familyPreferences.defaultFishPreference);
    setAllowedMeatTypes(familyPreferences.defaultAllowedMeatTypes);
    setMeatlessFriday(familyPreferences.defaultMeatlessOrFishFriday);
    setAvoidLast14Days(true);
    setSkipLowRated(false);
    setMinRatingThreshold(3);
    setExcludedTitles([]);
    setProposal(null);
    setServerPairedInfo(null);
    setUsedModel(null);
    setSaveNewDishToLibrary(true);
    setUpdatePairedLeftover(true);
    setError(null);
    setIsGenerating(false);
    setIsApplying(false);
  }, [entry, dishes.length, familyPreferences]);

  const localPairedEntry = React.useMemo(() => {
    if (!entry) {
      return null;
    }
    return findPairedLeftoverEntry(entry, allWeekEntries);
  }, [entry, allWeekEntries]);

  const activePairedInfo = serverPairedInfo
    ? serverPairedInfo
    : localPairedEntry
      ? {
          id: localPairedEntry.id,
          date: normalizeEntryDateString(localPairedEntry.date),
        }
      : null;

  const isStrictVege = isVegetarianOrVeganDiets(diets);

  const planSlotsForConstraint = React.useMemo(() => {
    if (!entry) {
      return [] as MealSlot[];
    }
    const set = new Set<MealSlot>([entry.slot]);
    for (const item of allWeekEntries) {
      set.add(item.slot);
    }
    return Array.from(set);
  }, [entry, allWeekEntries]);

  const desiredProteinOptions = React.useMemo(() => {
    if (!entry) {
      return DESIRED_PROTEIN_OPTIONS;
    }
    const effectiveMeatPercent = isStrictVege ? 0 : meatPercent;
    const effectiveFish: FishPreference = isStrictVege ? "NONE" : fishPreference;
    const baseConstraint = resolveSlotProteinConstraint({
      date: normalizeEntryDateString(entry.date),
      slot: entry.slot,
      planSlots: planSlotsForConstraint,
      diets,
      meatPercent: effectiveMeatPercent,
      meatScope: familyPreferences.defaultMeatScope,
      fishPreference: effectiveFish,
      meatlessOrFishFriday: isStrictVege ? false : meatlessFriday,
      desiredProteinType: "ANY",
      allowedMeatTypes:
        isStrictVege || effectiveMeatPercent === 0 ? [] : allowedMeatTypes,
    });

    let anyLabel = "Wg preferencji Rodziny";
    if (baseConstraint.requiredProteinType === "VEGETARIAN") {
      anyLabel = "Wg planu (Bezmięsne)";
    } else if (baseConstraint.requiredProteinType === "MEAT") {
      anyLabel = "Wg planu (Mięsne)";
    } else if (baseConstraint.requiredProteinType === "FISH") {
      anyLabel = "Wg planu (Rybne)";
    } else if (!baseConstraint.allowedProteinTypes.includes("MEAT")) {
      anyLabel = "Wg planu (Bez mięsa)";
    } else if (!baseConstraint.allowedProteinTypes.includes("FISH")) {
      anyLabel = "Wg planu (Bez ryb)";
    }

    const options: Array<{ value: DesiredProteinType; label: string }> = [
      { value: "ANY", label: anyLabel },
    ];

    for (const opt of DESIRED_PROTEIN_OPTIONS) {
      if (opt.value === "ANY") {
        continue;
      }
      if (
        opt.value === "MEAT" &&
        (isStrictVege ||
          effectiveMeatPercent === 0 ||
          baseConstraint.isFridayMeatlessSlot)
      ) {
        continue;
      }
      if (opt.value === "FISH" && (isStrictVege || effectiveFish === "NONE")) {
        continue;
      }
      options.push(opt);
    }

    return options;
  }, [
    entry,
    isStrictVege,
    meatPercent,
    fishPreference,
    planSlotsForConstraint,
    diets,
    familyPreferences.defaultMeatScope,
    meatlessFriday,
    allowedMeatTypes,
  ]);

  const effectiveDesiredProtein = desiredProteinOptions.some(
    (opt) => opt.value === desiredProteinType,
  )
    ? desiredProteinType
    : "ANY";

  function toggleDiet(value: DietValue) {
    setDiets((prev) => {
      if (value === "STANDARD") {
        return ["STANDARD"];
      }
      const withoutStandard = prev.filter((item) => item !== "STANDARD");
      const next = withoutStandard.includes(value)
        ? withoutStandard.filter((item) => item !== value)
        : [...withoutStandard, value];
      const finalDiets: DietValue[] = next.length === 0 ? ["STANDARD"] : next;
      if (isVegetarianOrVeganDiets(finalDiets)) {
        setMeatPercent(0);
        setFishPreference("NONE");
        setMeatlessFriday(false);
      }
      return finalDiets;
    });
  }

  async function requestProposal(nextExcludedTitles: string[]) {
    if (!entry) {
      return;
    }

    setError(null);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/ai/meal-plan/regenerate-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: entry.id,
          source,
          cuisine: cuisine.trim(),
          diets,
          meatPercent: isStrictVege ? 0 : meatPercent,
          meatScope: familyPreferences.defaultMeatScope,
          fishPreference: isStrictVege ? "NONE" : fishPreference,
          desiredProteinType: effectiveDesiredProtein,
          allowedMeatTypes:
            isStrictVege || meatPercent === 0 ? [] : allowedMeatTypes,
          meatlessOrFishFriday: isStrictVege ? false : meatlessFriday,
          avoidLast14Days,
          minRatingThreshold:
            source !== "AI_ONLY" && skipLowRated ? minRatingThreshold : null,
          notes: notes.trim(),
          excludeTitles: nextExcludedTitles,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        model?: string | null;
        proposal?: RegeneratedProposalDto;
        pairedLeftoverEntry?: { id: string; date: string } | null;
        error?: string;
      } | null;

      if (!response.ok || !data?.proposal) {
        setError(
          data?.error ?? "Nie udało się wygenerować nowej propozycji posiłku.",
        );
        return;
      }

      setExcludedTitles(nextExcludedTitles);
      setProposal(data.proposal);
      setServerPairedInfo(data.pairedLeftoverEntry ?? null);
      setUsedModel(data.model ?? null);
      setStep("preview");
    } catch {
      setError(
        "Błąd połączenia z serwerem podczas generowania propozycji posiłku.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleApplyProposal() {
    if (!entry || !proposal) {
      return;
    }

    setError(null);
    setIsApplying(true);

    try {
      const response = await fetch(
        `/api/meal-plans/${encodeURIComponent(entry.id)}/apply-proposal`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceType: proposal.sourceType,
            dishId: proposal.dishId,
            saveNewDishToLibrary:
              proposal.sourceType === "AI_NEW" ? saveNewDishToLibrary : false,
            updatePairedLeftover: activePairedInfo
              ? updatePairedLeftover
              : false,
            newDish: proposal.newDish,
          }),
        },
      );

      const data = (await response.json().catch(() => null)) as {
        entries?: MealPlanEntryDto[];
        createdDish?: DishOptionDto | null;
        error?: string;
      } | null;

      if (!response.ok || !data?.entries) {
        setError(
          data?.error ?? "Nie udało się zapisać nowej propozycji w kalendarzu.",
        );
        return;
      }

      const message =
        activePairedInfo && updatePairedLeftover
          ? `Zastosowano „${proposal.dishName}” (razem z Dniem 2).`
          : `Zastosowano „${proposal.dishName}” w kalendarzu.`;

      onApplied({
        updatedEntries: data.entries,
        createdDish: data.createdDish ?? null,
        message,
      });
      onClose();
    } catch {
      setError("Błąd połączenia z serwerem podczas zapisywania propozycji.");
    } finally {
      setIsApplying(false);
    }
  }

  const entryTitle = entry?.dish?.name ?? entry?.customTitle ?? "Posiłek";
  const entryDate = entry ? normalizeEntryDateString(entry.date) : "";

  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open && !isGenerating && !isApplying) {
          onClose();
        }
      }}
      title={
        step === "config"
          ? "Wygeneruj ponownie z AI"
          : "Podgląd nowej propozycji AI"
      }
      description={
        entry
          ? `${getPolishWeekdayName(entryDate)}, ${formatPolishDayMonth(entryDate)} · ${MEAL_SLOT_LABELS[entry.slot]}`
          : undefined
      }
      className="sm:max-w-2xl"
    >
      {entry ? (
        <div className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {step === "config" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
                    Zastępowany posiłek
                  </p>
                  <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                    {entryTitle}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                    MEAL_SLOT_THEME[entry.slot].badgeClass,
                  )}
                >
                  {MEAL_SLOT_THEME[entry.slot].shortLabel} · {entry.servings} p.
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="regen-source">Źródło propozycji</Label>
                  <Select
                    id="regen-source"
                    value={source}
                    disabled={isGenerating}
                    onChange={(event) =>
                      setSource(event.target.value as PlanSourceMode)
                    }
                  >
                    <option value="MIXED" disabled={dishes.length === 0}>
                      Miks (baza + nowości AI)
                    </option>
                    <option value="AI_ONLY">Tylko nowości AI</option>
                    <option value="DB_ONLY" disabled={dishes.length === 0}>
                      Tylko z domowej bazy
                    </option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="regen-protein">Typ potrawy</Label>
                  <Select
                    id="regen-protein"
                    value={effectiveDesiredProtein}
                    disabled={isGenerating}
                    onChange={(event) =>
                      setDesiredProteinType(
                        event.target.value as DesiredProteinType,
                      )
                    }
                  >
                    {desiredProteinOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="regen-notes">
                  Krótka wskazówka dla AI (opcjonalnie)
                </Label>
                <Textarea
                  id="regen-notes"
                  rows={2}
                  maxLength={500}
                  disabled={isGenerating}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Np. coś szybkiego do 25 min, z kaszą albo do odgrzania..."
                />
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]/50"
                >
                  <span>
                    Więcej preferencji (kuchnia, diety, mięsa, oceny)
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="h-4 w-4 text-[var(--muted-foreground)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
                  )}
                </button>

                {showAdvanced ? (
                  <div className="space-y-4 border-t border-[var(--border)] p-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="regen-cuisine" className="text-xs">
                        Kuchnia
                      </Label>
                      <Input
                        id="regen-cuisine"
                        maxLength={60}
                        disabled={isGenerating}
                        value={cuisine}
                        onChange={(event) => setCuisine(event.target.value)}
                        placeholder="Dowolna (np. polska, włoska, azjatycka)"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Diety / ograniczenia</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {DIET_OPTIONS.map((opt) => {
                          const active = diets.includes(opt.value);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={isGenerating}
                              onClick={() => toggleDiet(opt.value)}
                              className={cn(
                                "cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                                active
                                  ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                              )}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {!isStrictVege ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="regen-meat-percent" className="text-xs">
                            Udział mięsa (wg planu)
                          </Label>
                          <Select
                            id="regen-meat-percent"
                            value={String(meatPercent)}
                            disabled={isGenerating}
                            onChange={(event) =>
                              setMeatPercent(
                                Number.parseInt(event.target.value, 10),
                              )
                            }
                          >
                            {MEAT_PERCENT_PRESETS.map((preset) => (
                              <option
                                key={preset.value}
                                value={String(preset.value)}
                              >
                                {preset.value}% — {preset.label}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="regen-fish" className="text-xs">
                            Ryby
                          </Label>
                          <Select
                            id="regen-fish"
                            value={fishPreference}
                            disabled={isGenerating}
                            onChange={(event) =>
                              setFishPreference(
                                event.target.value as FishPreference,
                              )
                            }
                          >
                            {FISH_PREFERENCE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>
                    ) : null}

                    <MeatTypesSelector
                      value={allowedMeatTypes}
                      onChange={setAllowedMeatTypes}
                      disabled={
                        isGenerating || isStrictVege || meatPercent === 0
                      }
                      disabledReason={
                        isStrictVege
                          ? "Wyłączone przy diecie wegetariańskiej lub wegańskiej."
                          : "Wyłączone przy udziale mięsa 0%."
                      }
                      compact
                    />

                    <div className="space-y-2.5">
                      {!isStrictVege ? (
                        <div className="flex items-center justify-between gap-2">
                          <Label
                            htmlFor="regen-friday"
                            className="text-xs font-medium"
                          >
                            Piątek bezmięsny / rybny
                          </Label>
                          <Switch
                            id="regen-friday"
                            checked={meatlessFriday}
                            onCheckedChange={setMeatlessFriday}
                            disabled={isGenerating}
                          />
                        </div>
                      ) : null}

                      <div className="flex items-center justify-between gap-2">
                        <Label
                          htmlFor="regen-avoid-14"
                          className="text-xs font-medium"
                        >
                          Unikaj dań z ostatnich 14 dni
                        </Label>
                        <Switch
                          id="regen-avoid-14"
                          checked={avoidLast14Days}
                          onCheckedChange={setAvoidLast14Days}
                          disabled={isGenerating}
                        />
                      </div>

                      {source !== "AI_ONLY" ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label
                            htmlFor="regen-skip-low"
                            className="text-xs font-medium"
                          >
                            Pomijaj potrawy z bazy poniżej progu
                          </Label>
                          <div className="flex items-center gap-2">
                            {skipLowRated ? (
                              <Select
                                aria-label="Minimalna ocena"
                                value={String(minRatingThreshold)}
                                onChange={(event) =>
                                  setMinRatingThreshold(
                                    Number.parseInt(
                                      event.target.value,
                                      10,
                                    ) as MinRatingThreshold,
                                  )
                                }
                                className="h-8 w-24 text-xs"
                              >
                                {MIN_RATING_THRESHOLD_OPTIONS.map((opt) => (
                                  <option
                                    key={opt.value}
                                    value={String(opt.value)}
                                  >
                                    {opt.label}
                                  </option>
                                ))}
                              </Select>
                            ) : null}
                            <Switch
                              id="regen-skip-low"
                              checked={skipLowRated}
                              onCheckedChange={setSkipLowRated}
                              disabled={isGenerating}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              {excludedTitles.length > 0 ? (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
                  <span>
                    Pominięte już w tej sesji: {excludedTitles.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExcludedTitles([])}
                    className="cursor-pointer font-medium text-[var(--primary)] hover:underline"
                  >
                    Wyczyść
                  </button>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isGenerating}
                  onClick={onClose}
                >
                  Anuluj
                </Button>
                <Button
                  type="button"
                  variant="ai"
                  disabled={isGenerating}
                  onClick={() => void requestProposal(excludedTitles)}
                >
                  {isGenerating ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Generowanie...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Wygeneruj propozycję
                    </>
                  )}
                </Button>
              </div>
            </>
          ) : proposal ? (
            <>
              <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={
                      proposal.sourceType === "AI_NEW" ? "success" : "secondary"
                    }
                  >
                    {proposal.sourceType === "AI_NEW" ? "Nowość AI" : "Z bazy"}
                  </Badge>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                      PROTEIN_TYPE_BADGE_CLASS[proposal.proteinType],
                    )}
                  >
                    {PROTEIN_TYPE_LABELS[proposal.proteinType]}
                  </span>
                  <Badge variant="outline">
                    {DISH_CATEGORY_LABELS[proposal.dishCategory]}
                  </Badge>
                  {usedModel ? (
                    <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">
                      Model: {usedModel}
                    </span>
                  ) : null}
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--foreground)]">
                    {proposal.dishName}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {proposal.servings} porcji
                    </span>
                    {proposal.newDish?.prepTimeMinutes ? (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {proposal.newDish.prepTimeMinutes} min
                      </span>
                    ) : null}
                  </div>
                </div>

                {proposal.notes ? (
                  <p className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
                    {proposal.notes}
                  </p>
                ) : null}

                {proposal.newDish ? (
                  <div className="space-y-3 border-t border-[var(--border)] pt-3">
                    {proposal.newDish.ingredients.length > 0 ? (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[var(--foreground)]">
                          Składniki ({proposal.newDish.ingredients.length})
                        </p>
                        <ul className="grid grid-cols-1 gap-1 text-xs text-[var(--muted-foreground)] sm:grid-cols-2">
                          {proposal.newDish.ingredients.map((ing, idx) => (
                            <li
                              key={`${ing.name}-${idx}`}
                              className="flex justify-between gap-2 rounded-lg bg-[var(--card)] px-2.5 py-1.5"
                            >
                              <span className="truncate text-[var(--foreground)]">
                                {ing.name}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {ing.amount} {INGREDIENT_UNIT_LABELS[ing.unit]}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {proposal.newDish.instructions ? (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[var(--foreground)]">
                          Przygotowanie
                        </p>
                        <p className="max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-[var(--card)] p-2.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
                          {proposal.newDish.instructions}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Propozycja pochodzi z Twojej domowej Książki kucharskiej —
                    po zastosowaniu składniki i przepis zostaną podpięte z bazy.
                  </p>
                )}
              </div>

              {proposal.sourceType === "AI_NEW" ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="regen-save-library"
                      className="text-sm font-medium"
                    >
                      Zapisz nową potrawę w domowej bazie potraw
                    </Label>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Poprzednia potrawa pozostanie nienaruszona w Książce
                      kucharskiej.
                    </p>
                  </div>
                  <Switch
                    id="regen-save-library"
                    checked={saveNewDishToLibrary}
                    onCheckedChange={setSaveNewDishToLibrary}
                    disabled={isApplying}
                  />
                </div>
              ) : null}

              {activePairedInfo ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="regen-update-paired"
                      className="text-sm font-medium"
                    >
                      Zaktualizuj także powiązany Dzień 2 (
                      {formatPolishDayMonth(activePairedInfo.date)})
                    </Label>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Oba dni otrzymają nową potrawę w jednej transakcji.
                    </p>
                  </div>
                  <Switch
                    id="regen-update-paired"
                    checked={updatePairedLeftover}
                    onCheckedChange={setUpdatePairedLeftover}
                    disabled={isApplying}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isGenerating || isApplying}
                    onClick={() => {
                      const nextExcluded = dedupeTitles(
                        [...excludedTitles, proposal.dishName],
                        50,
                      );
                      setExcludedTitles(nextExcluded);
                      setStep("config");
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Zmień kryteria
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isGenerating || isApplying}
                    onClick={() => {
                      const nextExcluded = dedupeTitles(
                        [...excludedTitles, proposal.dishName],
                        50,
                      );
                      void requestProposal(nextExcluded);
                    }}
                  >
                    {isGenerating ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        Losowanie...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Wylosuj inną
                      </>
                    )}
                  </Button>
                </div>

                <Button
                  type="button"
                  disabled={isGenerating || isApplying}
                  onClick={() => void handleApplyProposal()}
                >
                  {isApplying ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Zapisywanie...
                    </>
                  ) : (
                    "Zastosuj w kalendarzu"
                  )}
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}
