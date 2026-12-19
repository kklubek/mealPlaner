"use client";

import * as React from "react";
import type { MealSlot } from "@prisma/client";
import {
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { dedupeTitles } from "@/lib/ai/meal-plan-diversity";
import {
  MIN_RATING_THRESHOLD_OPTIONS,
  type MinRatingThreshold,
} from "@/lib/dish-ratings";
import {
  computeProteinGuidance,
  formatProteinPreviewSummary,
  isVegetarianOrVeganDiets,
  MEAT_TYPE_LABELS,
  resolveSlotProteinConstraint,
  summarizeDraftProteinBalance,
  type DesiredProteinType,
  type FamilyDietaryPreferences,
  type FishPreference,
  type MeatScope,
  type MeatType,
} from "@/lib/ai/meal-plan-protein";
import { MeatTypesSelector } from "@/components/shared/meat-types-selector";
import {
  addDays,
  formatPolishDayMonth,
  getDateRangeList,
  getPolishWeekdayName,
  getTodayDateString,
} from "@/lib/date-utils";
import {
  findFirstUnplannedDate,
  resolveAutoPlanSearchStartDate,
  type ScheduledMealSlot,
} from "@/lib/meal-plan-schedule";
import {
  DESIRED_PROTEIN_OPTIONS,
  DIET_OPTIONS,
  FISH_PREFERENCE_OPTIONS,
  MEAL_SLOT_LABELS,
  MEAL_SLOT_ORDER,
  MEAT_PERCENT_PRESETS,
  MEAT_SCOPE_OPTIONS,
  PROTEIN_TYPE_LABELS,
} from "@/lib/labels";
import { MEAL_SLOT_THEME, PROTEIN_TYPE_BADGE_CLASS } from "@/lib/ui-theme";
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
  DraftEntryDto,
  DraftGenerationConfigDto,
} from "@/components/plan/types";

export type AutoPlanBackgroundStatus = {
  state: "PENDING" | "COMPLETED" | "FAILED";
  error?: string;
} | null;

interface AutoPlannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultStartDate: string;
  todayStr: string;
  currentEntries: ReadonlyArray<ScheduledMealSlot>;
  dishes: DishOptionDto[];
  familyPreferences: FamilyDietaryPreferences;
  onCommitted: (summaryMessage: string) => void;
  onBackgroundStatusChange?: (status: AutoPlanBackgroundStatus) => void;
}

type PlanSourceMode = "DB_ONLY" | "MIXED" | "AI_ONLY";

const ACTIVE_JOB_STORAGE_KEY = "planer-posilkow:ai-meal-plan-job-id";
const POLL_INTERVAL_MS = 2500;
const MAX_VISIBLE_POLL_ERRORS = 8;

const SOURCE_OPTIONS: Array<{
  value: PlanSourceMode;
  label: string;
  description: string;
}> = [
  {
    value: "DB_ONLY",
    label: "Tylko baza",
    description: "Wyłącznie potrawy zapisane w książce kucharskiej Rodziny.",
  },
  {
    value: "MIXED",
    label: "Miks (~70% baza + 30% nowości AI)",
    description: "Łączy sprawdzone domowe dania ze świeżymi inspiracjami.",
  },
  {
    value: "AI_ONLY",
    label: "Tylko nowości AI",
    description: "Zaproponuje całkowicie nowe przepisy na cały okres.",
  },
];

interface DraftPayloadDto {
  planSummary: string;
  entries: Array<Omit<DraftEntryDto, "draftKey">>;
  generationConfig?: DraftGenerationConfigDto;
}

interface ApiStartJobResponse {
  jobId?: string;
  activeJobId?: string;
  status?: "PENDING";
  model?: string | null;
  createdAt?: string;
  error?: string;
}

interface ApiActiveJobResponse {
  activeJob?: {
    jobId: string;
    status: "PENDING";
    model: string | null;
    createdAt: string;
  } | null;
}

interface ApiJobStatusResponse {
  jobId?: string;
  status?: "PENDING" | "COMPLETED" | "FAILED";
  model?: string | null;
  createdAt?: string;
  draft?: DraftPayloadDto;
  error?: string;
}

function readStoredJobId(): string | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredJobId(jobId: string): void {
  try {
    window.sessionStorage.setItem(ACTIVE_JOB_STORAGE_KEY, jobId);
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

function clearStoredJobId(): void {
  try {
    window.sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

const DEFAULT_SELECTED_SLOTS: MealSlot[] = ["SOUP", "MAIN"];

export function AutoPlannerDialog({
  open,
  onOpenChange,
  defaultStartDate,
  todayStr,
  currentEntries,
  dishes,
  familyPreferences,
  onCommitted,
  onBackgroundStatusChange,
}: AutoPlannerDialogProps) {
  const [step, setStep] = React.useState<"config" | "draft">("config");

  const initialSearchFromDate = resolveAutoPlanSearchStartDate(
    defaultStartDate,
    todayStr,
  );
  const [searchFromDate, setSearchFromDate] = React.useState(initialSearchFromDate);
  const [scheduledEntries, setScheduledEntries] = React.useState<ScheduledMealSlot[]>(
    () => [...currentEntries],
  );
  const [hasManualStartDate, setHasManualStartDate] = React.useState(false);
  const [isLoadingSchedule, setIsLoadingSchedule] = React.useState(false);
  const [selectedSlots, setSelectedSlots] = React.useState<MealSlot[]>(
    DEFAULT_SELECTED_SLOTS,
  );
  const [startDate, setStartDate] = React.useState(() =>
    findFirstUnplannedDate(
      initialSearchFromDate,
      DEFAULT_SELECTED_SLOTS,
      currentEntries,
    ),
  );
  const [daysCount, setDaysCount] = React.useState("7");
  const [source, setSource] = React.useState<PlanSourceMode>(
    dishes.length > 0 ? "MIXED" : "AI_ONLY",
  );
  const [defaultServings, setDefaultServings] = React.useState(
    String(familyPreferences.defaultServings),
  );
  const [cuisine, setCuisine] = React.useState("");
  const [diets, setDiets] = React.useState<string[]>(
    familyPreferences.defaultDiets,
  );
  const [meatPercent, setMeatPercent] = React.useState(
    familyPreferences.defaultMeatPercent,
  );
  const [meatScope, setMeatScope] = React.useState<MeatScope>(
    familyPreferences.defaultMeatScope,
  );
  const [fishPreference, setFishPreference] = React.useState<FishPreference>(
    familyPreferences.defaultFishPreference,
  );
  const [allowedMeatTypes, setAllowedMeatTypes] = React.useState<MeatType[]>(
    familyPreferences.defaultAllowedMeatTypes,
  );
  const [cookTwoDays, setCookTwoDays] = React.useState(true);
  const [meatlessFriday, setMeatlessFriday] = React.useState(
    familyPreferences.defaultMeatlessOrFishFriday,
  );
  const [avoidLast14Days, setAvoidLast14Days] = React.useState(true);
  const [skipLowRated, setSkipLowRated] = React.useState(false);
  const [minRatingThreshold, setMinRatingThreshold] =
    React.useState<MinRatingThreshold>(3);
  const [notes, setNotes] = React.useState("");

  const [isGenerating, setIsGenerating] = React.useState(false);
  const [activeJobId, setActiveJobId] = React.useState<string | null>(null);
  const [jobStartedAtMs, setJobStartedAtMs] = React.useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  const [isCommitting, setIsCommitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [planSummary, setPlanSummary] = React.useState("");
  const [usedModel, setUsedModel] = React.useState<string | null>(null);
  const [draftEntries, setDraftEntries] = React.useState<DraftEntryDto[]>([]);
  const [excludedVariantTitles, setExcludedVariantTitles] = React.useState<
    string[]
  >([]);
  const [slotExcludedTitles, setSlotExcludedTitles] = React.useState<
    Record<string, string[]>
  >({});
  const [slotDesiredProtein, setSlotDesiredProtein] = React.useState<
    Record<string, DesiredProteinType>
  >({});
  const [swappingDraftKey, setSwappingDraftKey] = React.useState<string | null>(
    null,
  );
  const [saveNewDishesToLibrary, setSaveNewDishesToLibrary] = React.useState(true);
  const [expandNewDishInstructions, setExpandNewDishInstructions] =
    React.useState(false);
  const [overwriteExistingSlots, setOverwriteExistingSlots] = React.useState(false);

  const currentEntriesRef = React.useRef(currentEntries);
  React.useEffect(() => {
    currentEntriesRef.current = currentEntries;
  }, [currentEntries]);

  const onBackgroundStatusChangeRef = React.useRef(onBackgroundStatusChange);
  React.useEffect(() => {
    onBackgroundStatusChangeRef.current = onBackgroundStatusChange;
  }, [onBackgroundStatusChange]);

  const applyCompletedDraft = React.useCallback(
    (draft: DraftPayloadDto, model: string | null | undefined) => {
      if (draft.generationConfig) {
        const cfg = draft.generationConfig;
        setSelectedSlots(cfg.slots.length > 0 ? cfg.slots : DEFAULT_SELECTED_SLOTS);
        setSource(cfg.source);
        setCuisine(cfg.cuisine);
        setDiets(cfg.diets.length > 0 ? cfg.diets : ["STANDARD"]);
        setMeatPercent(cfg.meatPercent);
        setMeatScope(cfg.meatScope);
        setFishPreference(cfg.fishPreference);
        setMeatlessFriday(cfg.meatlessOrFishFriday);
        setAvoidLast14Days(cfg.avoidLast14Days);
        if (
          typeof cfg.minRatingThreshold === "number" &&
          cfg.minRatingThreshold >= 2 &&
          cfg.minRatingThreshold <= 5
        ) {
          setSkipLowRated(true);
          setMinRatingThreshold(cfg.minRatingThreshold as MinRatingThreshold);
        } else {
          setSkipLowRated(false);
        }
        setNotes(cfg.notes);
        if (cfg.meatPercent > 0 && !isVegetarianOrVeganDiets(cfg.diets)) {
          setAllowedMeatTypes(cfg.allowedMeatTypes);
        }
      }
      setPlanSummary(draft.planSummary);
      setUsedModel(model ?? null);
      setDraftEntries(
        draft.entries.map((item, idx) => ({
          ...item,
          draftKey: `${item.date}-${item.slot}-${idx}`,
        })),
      );
      setSlotExcludedTitles({});
      setSlotDesiredProtein({});
      setSwappingDraftKey(null);
      setExpandNewDishInstructions(false);
      setStep("draft");
      setError(null);
      setIsGenerating(false);
      setActiveJobId(null);
      setJobStartedAtMs(null);
      onBackgroundStatusChangeRef.current?.({ state: "COMPLETED" });
    },
    [],
  );

  // Sync search bounds and load upcoming scheduled slots when opening config step
  React.useEffect(() => {
    if (!open) {
      setHasManualStartDate(false);
      setIsLoadingSchedule(false);
      return;
    }

    if (isGenerating || activeJobId || step !== "config") {
      return;
    }

    const nextSearchFrom = resolveAutoPlanSearchStartDate(
      defaultStartDate,
      getTodayDateString(),
    );
    setSearchFromDate(nextSearchFrom);
    setScheduledEntries([...currentEntriesRef.current]);
    setExpandNewDishInstructions(false);
    setSlotExcludedTitles({});
    setSlotDesiredProtein({});
    setSwappingDraftKey(null);

    let cancelled = false;
    const controller = new AbortController();
    setIsLoadingSchedule(true);

    async function loadUpcomingSchedule() {
      try {
        const response = await fetch(
          `/api/meal-plans?from=${encodeURIComponent(nextSearchFrom)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!response.ok || cancelled) {
          return;
        }
        const data = (await response.json().catch(() => null)) as {
          entries?: Array<{ date?: unknown; slot?: unknown }>;
        } | null;
        if (cancelled || !Array.isArray(data?.entries)) {
          return;
        }

        const normalized: ScheduledMealSlot[] = [];
        for (const item of data.entries) {
          if (
            typeof item.date === "string" &&
            typeof item.slot === "string" &&
            MEAL_SLOT_ORDER.includes(item.slot as MealSlot)
          ) {
            normalized.push({
              date: item.date.slice(0, 10),
              slot: item.slot as MealSlot,
            });
          }
        }
        setScheduledEntries(normalized);
      } catch {
        // Keep visible-week fallback entries when upcoming schedule fetch fails
      } finally {
        if (!cancelled) {
          setIsLoadingSchedule(false);
        }
      }
    }

    void loadUpcomingSchedule();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, defaultStartDate, isGenerating, activeJobId, step]);

  const suggestedStartDate = React.useMemo(
    () =>
      findFirstUnplannedDate(searchFromDate, selectedSlots, scheduledEntries),
    [searchFromDate, selectedSlots, scheduledEntries],
  );

  React.useEffect(() => {
    if (
      open &&
      !isGenerating &&
      !activeJobId &&
      step === "config" &&
      !hasManualStartDate
    ) {
      setStartDate(suggestedStartDate);
    }
  }, [
    open,
    isGenerating,
    activeJobId,
    step,
    hasManualStartDate,
    suggestedStartDate,
  ]);

  // Restore stored or active family background job on mount
  React.useEffect(() => {
    let cancelled = false;

    async function restoreJob() {
      const storedJobId = readStoredJobId();
      if (storedJobId) {
        setActiveJobId(storedJobId);
        setJobStartedAtMs(Date.now());
        setElapsedSeconds(0);
        setIsGenerating(true);
        return;
      }

      try {
        const response = await fetch("/api/ai/meal-plan", {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok || cancelled) {
          return;
        }
        const data = (await response.json().catch(() => null)) as
          | ApiActiveJobResponse
          | null;
        if (cancelled || !data?.activeJob?.jobId) {
          return;
        }

        const startedMs = Date.parse(data.activeJob.createdAt);
        writeStoredJobId(data.activeJob.jobId);
        setActiveJobId(data.activeJob.jobId);
        setJobStartedAtMs(Number.isFinite(startedMs) ? startedMs : Date.now());
        setElapsedSeconds(
          Number.isFinite(startedMs)
            ? Math.max(0, Math.floor((Date.now() - startedMs) / 1000))
            : 0,
        );
        setIsGenerating(true);
        onBackgroundStatusChangeRef.current?.({ state: "PENDING" });
      } catch {
        // Silent recovery failure on initial mount
      }
    }

    void restoreJob();

    return () => {
      cancelled = true;
    };
  }, []);

  // Resilient polling loop for active background job (runs even when dialog is closed)
  React.useEffect(() => {
    if (!activeJobId) {
      return;
    }

    const currentJobId = activeJobId;
    let cancelled = false;
    let timeoutId: number | null = null;
    let inFlight = false;
    let consecutiveVisibleErrors = 0;

    function clearScheduledPoll() {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    }

    function scheduleNextPoll() {
      clearScheduledPoll();
      if (!cancelled) {
        timeoutId = window.setTimeout(() => {
          void pollOnce();
        }, POLL_INTERVAL_MS);
      }
    }

    async function pollOnce() {
      if (cancelled || inFlight) {
        return;
      }

      inFlight = true;
      clearScheduledPoll();

      try {
        const response = await fetch(
          `/api/ai/meal-plan/${encodeURIComponent(currentJobId)}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );
        if (cancelled) {
          return;
        }

        if (response.status === 404) {
          clearStoredJobId();
          setActiveJobId(null);
          setJobStartedAtMs(null);
          setIsGenerating(false);
          onBackgroundStatusChangeRef.current?.(null);
          return;
        }

        if (response.status === 401 || response.status === 403) {
          const authMsg =
            "Sesja wygasła lub brak uprawnień. Odśwież stronę i zaloguj się ponownie.";
          clearStoredJobId();
          setActiveJobId(null);
          setJobStartedAtMs(null);
          setIsGenerating(false);
          setError(authMsg);
          onBackgroundStatusChangeRef.current?.({ state: "FAILED", error: authMsg });
          return;
        }

        const data = (await response.json().catch(() => null)) as
          | ApiJobStatusResponse
          | null;

        if (!response.ok || !data?.status) {
          throw new Error("Invalid status response");
        }

        consecutiveVisibleErrors = 0;

        if (data.status === "PENDING") {
          if (data.createdAt) {
            const parsedStart = Date.parse(data.createdAt);
            if (Number.isFinite(parsedStart)) {
              setJobStartedAtMs(parsedStart);
            }
          }
          setIsGenerating(true);
          onBackgroundStatusChangeRef.current?.({ state: "PENDING" });
          scheduleNextPoll();
          return;
        }

        if (data.status === "COMPLETED" && data.draft) {
          applyCompletedDraft(data.draft, data.model);
          return;
        }

        const errMsg =
          data.error ?? "Nie udało się wygenerować planu tygodniowego.";
        clearStoredJobId();
        setActiveJobId(null);
        setJobStartedAtMs(null);
        setIsGenerating(false);
        setError(errMsg);
        onBackgroundStatusChangeRef.current?.({ state: "FAILED", error: errMsg });
      } catch {
        if (cancelled) {
          return;
        }

        const isHiddenOrOffline =
          document.visibilityState === "hidden" ||
          (typeof navigator !== "undefined" && navigator.onLine === false);

        if (!isHiddenOrOffline) {
          consecutiveVisibleErrors += 1;
        }

        if (consecutiveVisibleErrors >= MAX_VISIBLE_POLL_ERRORS) {
          const errMsg =
            "Błąd połączenia z serwerem podczas generowania planu.";
          setActiveJobId(null);
          setJobStartedAtMs(null);
          setIsGenerating(false);
          setError(errMsg);
          onBackgroundStatusChangeRef.current?.({ state: "FAILED", error: errMsg });
          return;
        }

        scheduleNextPoll();
      } finally {
        inFlight = false;
      }
    }

    function handleImmediatePoll() {
      if (cancelled) {
        return;
      }
      consecutiveVisibleErrors = 0;
      void pollOnce();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        handleImmediatePoll();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleImmediatePoll);
    window.addEventListener("online", handleImmediatePoll);

    void pollOnce();

    return () => {
      cancelled = true;
      clearScheduledPoll();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleImmediatePoll);
      window.removeEventListener("online", handleImmediatePoll);
    };
  }, [activeJobId, applyCompletedDraft]);

  // Live elapsed time counter while generating
  React.useEffect(() => {
    if (!isGenerating || jobStartedAtMs === null) {
      return;
    }

    const updateElapsed = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - jobStartedAtMs) / 1000)));
    };

    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [isGenerating, jobStartedAtMs]);

  // Progressive-enhancement Screen Wake Lock while modal is open and generating
  React.useEffect(() => {
    if (!open || !isGenerating) {
      return;
    }

    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;

    navigator.wakeLock
      .request("screen")
      .then((acquired) => {
        if (cancelled) {
          if (!acquired.released) {
            void acquired.release().catch(() => undefined);
          }
          return;
        }
        sentinel = acquired;
      })
      .catch(() => {
        // Ignore wake lock rejection (battery saver, unsupported browser, etc.)
      });

    return () => {
      cancelled = true;
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => undefined);
      }
    };
  }, [open, isGenerating]);

  function toggleSlot(slot: MealSlot) {
    setSelectedSlots((prev) => {
      if (prev.includes(slot)) {
        if (prev.length === 1) {
          return prev;
        }
        return prev.filter((item) => item !== slot);
      }
      return [...prev, slot];
    });
  }

  function toggleDiet(value: string) {
    setDiets((prev) => {
      if (value === "STANDARD") {
        return ["STANDARD"];
      }
      const withoutStandard = prev.filter((item) => item !== "STANDARD");
      const next = withoutStandard.includes(value)
        ? withoutStandard.filter((item) => item !== value)
        : [...withoutStandard, value];
      const finalDiets = next.length === 0 ? ["STANDARD"] : next;
      if (isVegetarianOrVeganDiets(finalDiets)) {
        setMeatPercent(0);
        setFishPreference("NONE");
        setMeatlessFriday(false);
      }
      return finalDiets;
    });
  }

  const isStrictVege = isVegetarianOrVeganDiets(diets);

  const proteinPreviewSummary = React.useMemo(() => {
    const parsedDays = Number.parseInt(daysCount, 10);
    const clampedDays = Number.isFinite(parsedDays)
      ? Math.min(14, Math.max(1, parsedDays))
      : 7;
    const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
      ? startDate
      : todayStr;
    const targetDates = getDateRangeList(safeStart, clampedDays);
    const guidance = computeProteinGuidance({
      targetDates,
      slots: selectedSlots,
      meatPercent,
      meatScope,
      fishPreference,
      diets,
      meatlessOrFishFriday: meatlessFriday,
      allowedMeatTypes,
    });
    return formatProteinPreviewSummary(guidance);
  }, [
    daysCount,
    startDate,
    todayStr,
    selectedSlots,
    meatPercent,
    meatScope,
    fishPreference,
    diets,
    meatlessFriday,
    allowedMeatTypes,
  ]);

  async function startMealPlanGeneration(
    excludeTitles: string[],
    resetHistory: boolean,
  ) {
    setError(null);

    const parsedDays = Number.parseInt(daysCount, 10);
    const parsedServings = Number.parseInt(defaultServings, 10);

    if (resetHistory) {
      setExcludedVariantTitles([]);
      setSlotExcludedTitles({});
    } else {
      setExcludedVariantTitles(excludeTitles);
    }

    setIsGenerating(true);
    setJobStartedAtMs(Date.now());
    setElapsedSeconds(0);
    onBackgroundStatusChangeRef.current?.({ state: "PENDING" });

    try {
      const response = await fetch("/api/ai/meal-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate,
          daysCount: Number.isFinite(parsedDays) ? parsedDays : 7,
          slots: selectedSlots,
          source,
          defaultServings: Number.isFinite(parsedServings) ? parsedServings : 4,
          cuisine: cuisine.trim(),
          diets,
          meatPercent: isStrictVege ? 0 : meatPercent,
          meatScope,
          fishPreference: isStrictVege ? "NONE" : fishPreference,
          allowedMeatTypes: isStrictVege || meatPercent === 0 ? [] : allowedMeatTypes,
          cookTwoDaysForSoupsAndOnePot: cookTwoDays,
          meatlessOrFishFriday: isStrictVege ? false : meatlessFriday,
          avoidLast14Days,
          minRatingThreshold:
            source !== "AI_ONLY" && skipLowRated ? minRatingThreshold : null,
          notes: notes.trim(),
          excludeTitles,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | ApiStartJobResponse
        | null;

      if (response.status === 202 && data?.jobId) {
        const startedMs = data.createdAt ? Date.parse(data.createdAt) : Date.now();
        writeStoredJobId(data.jobId);
        setActiveJobId(data.jobId);
        setJobStartedAtMs(Number.isFinite(startedMs) ? startedMs : Date.now());
        return;
      }

      if (response.status === 409 && data?.activeJobId) {
        writeStoredJobId(data.activeJobId);
        setActiveJobId(data.activeJobId);
        setJobStartedAtMs(Date.now());
        return;
      }

      setError(
        data?.error ?? "Nie udało się uruchomić generowania planu tygodniowego.",
      );
      setIsGenerating(false);
      setJobStartedAtMs(null);
      onBackgroundStatusChangeRef.current?.(null);
    } catch {
      setError("Błąd połączenia z serwerem podczas uruchamiania generowania planu.");
      setIsGenerating(false);
      setJobStartedAtMs(null);
      onBackgroundStatusChangeRef.current?.(null);
    }
  }

  async function handleGenerateDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await startMealPlanGeneration(excludedVariantTitles, false);
  }

  async function handleRegenerateVariant() {
    if (isGenerating || isCommitting || swappingDraftKey !== null) {
      return;
    }
    const nextExcluded = dedupeTitles(
      [
        ...excludedVariantTitles,
        ...Object.values(slotExcludedTitles).flat(),
        ...draftEntries.map((item) => item.dishName),
      ],
      50,
    );
    await startMealPlanGeneration(nextExcluded, false);
  }

  const draftPlanSlots = React.useMemo(
    () => Array.from(new Set(draftEntries.map((item) => item.slot))),
    [draftEntries],
  );

  const getSlotDesiredProteinOptions = React.useCallback(
    (entry: DraftEntryDto): Array<{ value: DesiredProteinType; label: string }> => {
      const effectiveFish = isStrictVege ? "NONE" : fishPreference;
      const effectiveMeatPercent = isStrictVege ? 0 : meatPercent;
      const effectiveMeatlessFriday = isStrictVege ? false : meatlessFriday;
      const baseConstraint = resolveSlotProteinConstraint({
        date: entry.date,
        slot: entry.slot,
        planSlots: draftPlanSlots,
        diets,
        meatPercent: effectiveMeatPercent,
        meatScope,
        fishPreference: effectiveFish,
        meatlessOrFishFriday: effectiveMeatlessFriday,
        desiredProteinType: "ANY",
        allowedMeatTypes:
          isStrictVege || effectiveMeatPercent === 0 ? [] : allowedMeatTypes,
      });

      let anyLabel = "Wg planu";
      if (baseConstraint.requiredProteinType === "MEAT") {
        anyLabel = "Wg planu (Mięsne)";
      } else if (baseConstraint.requiredProteinType === "VEGETARIAN") {
        anyLabel = "Wg planu (Bezmięsne)";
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
    },
    [
      allowedMeatTypes,
      diets,
      draftPlanSlots,
      fishPreference,
      isStrictVege,
      meatPercent,
      meatScope,
      meatlessFriday,
    ],
  );

  async function handleSwapSlotWithAi(entry: DraftEntryDto) {
    if (isGenerating || isCommitting || swappingDraftKey !== null) {
      return;
    }

    setError(null);
    setSwappingDraftKey(entry.draftKey);

    const prevSlotExcluded = slotExcludedTitles[entry.draftKey] ?? [];
    const combinedExcluded = dedupeTitles(
      [...excludedVariantTitles, ...prevSlotExcluded, entry.dishName],
      50,
    );

    const otherDraftDishes = draftEntries
      .filter((item) => item.draftKey !== entry.draftKey)
      .map((item) => ({
        date: item.date,
        slot: item.slot,
        dishName: item.dishName,
      }));

    const slotOptions = getSlotDesiredProteinOptions(entry);
    const rawDesired = slotDesiredProtein[entry.draftKey] ?? "ANY";
    const effectiveDesiredProtein = slotOptions.some(
      (opt) => opt.value === rawDesired,
    )
      ? rawDesired
      : "ANY";

    try {
      const response = await fetch("/api/ai/meal-plan/swap-slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: entry.date,
          slot: entry.slot,
          planSlots: draftPlanSlots,
          servings: entry.servings,
          source,
          cuisine: cuisine.trim(),
          diets,
          meatPercent: isStrictVege ? 0 : meatPercent,
          meatScope,
          fishPreference: isStrictVege ? "NONE" : fishPreference,
          desiredProteinType: effectiveDesiredProtein,
          currentProteinType: entry.proteinType,
          allowedMeatTypes: isStrictVege || meatPercent === 0 ? [] : allowedMeatTypes,
          meatlessOrFishFriday: isStrictVege ? false : meatlessFriday,
          avoidLast14Days,
          minRatingThreshold:
            source !== "AI_ONLY" && skipLowRated ? minRatingThreshold : null,
          notes: notes.trim(),
          currentDishName: entry.dishName,
          otherDraftDishes,
          excludeTitles: combinedExcluded,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        model?: string | null;
        entry?: Omit<DraftEntryDto, "draftKey">;
        error?: string;
      } | null;

      if (!response.ok || !data?.entry) {
        setError(
          data?.error ??
            "Nie udało się wylosować innej propozycji dla tego posiłku.",
        );
        return;
      }

      const swapped = data.entry;
      const nextDayDate = addDays(entry.date, 1);
      const oldNameLower = entry.dishName.trim().toLowerCase();
      const shouldCascadeLeftover = !entry.isLeftover;

      setSlotExcludedTitles((prev) => ({
        ...prev,
        [entry.draftKey]: dedupeTitles(
          [...(prev[entry.draftKey] ?? []), entry.dishName],
          30,
        ),
      }));

      setDraftEntries((prev) =>
        prev.map((item) => {
          if (item.draftKey === entry.draftKey) {
            return {
              ...swapped,
              draftKey: item.draftKey,
              servings: item.servings,
              isLeftover: false,
            };
          }
          if (
            shouldCascadeLeftover &&
            item.date === nextDayDate &&
            item.slot === entry.slot &&
            item.isLeftover &&
            item.dishName.trim().toLowerCase() === oldNameLower
          ) {
            return {
              ...swapped,
              draftKey: item.draftKey,
              date: item.date,
              servings: item.servings,
              isLeftover: true,
            };
          }
          return item;
        }),
      );

      if (data.model) {
        setUsedModel(data.model);
      }
    } catch {
      setError(
        "Błąd połączenia z serwerem podczas podmiany propozycji posiłku.",
      );
    } finally {
      setSwappingDraftKey(null);
    }
  }

  function updateDraftEntry(draftKey: string, patch: Partial<DraftEntryDto>) {
    setDraftEntries((prev) =>
      prev.map((entry) => (entry.draftKey === draftKey ? { ...entry, ...patch } : entry)),
    );
  }

  function removeDraftEntry(draftKey: string) {
    setDraftEntries((prev) => prev.filter((entry) => entry.draftKey !== draftKey));
  }

  function swapDraftDishWithLibrary(draftKey: string, newDishId: string) {
    const selectedDish = dishes.find((d) => d.id === newDishId);
    if (!selectedDish) {
      return;
    }
    updateDraftEntry(draftKey, {
      sourceType: "FROM_DB",
      dishId: selectedDish.id,
      dishName: selectedDish.name,
      dishCategory: selectedDish.category,
      proteinType: selectedDish.proteinType,
      newDish: null,
    });
  }

  const draftProteinBalance = React.useMemo(
    () => summarizeDraftProteinBalance(draftEntries, meatScope),
    [draftEntries, meatScope],
  );

  const uniqueNewAiDishesCount = React.useMemo(() => {
    const names = new Set<string>();
    for (const entry of draftEntries) {
      if (entry.sourceType === "AI_NEW" && entry.newDish) {
        const key = entry.newDish.name.trim().toLowerCase();
        if (key) {
          names.add(key);
        }
      }
    }
    return names.size;
  }, [draftEntries]);

  async function handleCommitDraft() {
    if (draftEntries.length === 0) {
      setError("Plan jest pusty. Wróć do konfiguratora lub dodaj pozycje.");
      return;
    }

    const shouldExpandInstructions =
      saveNewDishesToLibrary &&
      expandNewDishInstructions &&
      uniqueNewAiDishesCount > 0;

    setError(null);
    setIsCommitting(true);

    try {
      const response = await fetch("/api/meal-plans/commit-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saveNewDishesToLibrary,
          overwriteExistingSlots,
          expandNewDishInstructions: shouldExpandInstructions,
          entries: draftEntries.map((entry) => ({
            date: entry.date,
            slot: entry.slot,
            sourceType: entry.sourceType,
            dishId: entry.dishId,
            servings: entry.servings,
            isLeftover: entry.isLeftover,
            notes: entry.notes,
            newDish: entry.newDish,
          })),
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        createdEntriesCount?: number;
        createdDishesCount?: number;
        expandedDishesCount?: number;
        expansionFailedCount?: number;
        error?: string;
      } | null;

      if (!response.ok || !data) {
        setError(data?.error ?? "Nie udało się zapisać planu do kalendarza.");
        return;
      }

      const entriesMsg = `Wpisano ${data.createdEntriesCount ?? draftEntries.length} posiłków do kalendarza`;
      const dishesMsg =
        data.createdDishesCount && data.createdDishesCount > 0
          ? ` oraz zapisano ${data.createdDishesCount} nowych potraw w bazie`
          : "";

      let expandedMsg = "";
      if (shouldExpandInstructions) {
        const expandedCount = data.expandedDishesCount ?? 0;
        const failedCount = data.expansionFailedCount ?? 0;
        if (expandedCount > 0 && failedCount > 0) {
          expandedMsg = ` (rozwinięto szczegółowe przepisy dla ${expandedCount} potraw; dla ${failedCount} zachowano opis z planu)`;
        } else if (expandedCount > 0) {
          expandedMsg = ` (rozwinięto szczegółowe przepisy dla ${expandedCount} potraw)`;
        } else if (failedCount > 0) {
          expandedMsg =
            " (nie udało się rozwinąć szczegółowych przepisów — zachowano podstawowe opisy z planu)";
        }
      }

      clearStoredJobId();
      setHasManualStartDate(false);
      setExcludedVariantTitles([]);
      setSlotExcludedTitles({});
      setSlotDesiredProtein({});
      setSwappingDraftKey(null);
      setExpandNewDishInstructions(false);
      setStep("config");
      onBackgroundStatusChangeRef.current?.(null);
      onOpenChange(false);
      onCommitted(`${entriesMsg}${dishesMsg}${expandedMsg}.`);
    } catch {
      setError("Błąd połączenia z serwerem podczas zatwierdzania planu.");
    } finally {
      setIsCommitting(false);
    }
  }

  const groupedByDate = React.useMemo(() => {
    const map = new Map<string, DraftEntryDto[]>();
    for (const entry of draftEntries) {
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [draftEntries]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === "config"
          ? "Zaplanuj automatycznie z AI"
          : "Podgląd propozycji planu (Draft)"
      }
      description={
        step === "config"
          ? "Skonfiguruj zakres dni, źródło potraw i preferencje. Zobaczysz podgląd przed zapisaniem do kalendarza."
          : usedModel
            ? `Wygenerowano modelem ${usedModel}. Możesz skorygować dowolny slot przed zatwierdzeniem.`
            : "Sprawdź i ewentualnie skoryguj propozycję przed zapisem."
      }
      className="sm:max-w-3xl"
    >
      {error ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {isGenerating ? (
        <Alert variant="default" className="mb-4 border-emerald-200 bg-emerald-50 text-emerald-900">
          <AlertDescription className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Generowanie planu trwa w tle na serwerze ({elapsedSeconds} s). Możesz
              bezpiecznie zablokować ekran telefonu lub zamknąć to okno — plan nie
              przepadnie.
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {step === "config" ? (
        <form onSubmit={handleGenerateDraft} className="space-y-4">
          <div className="space-y-1.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="auto-plan-start">Data początkowa</Label>
                <Input
                  id="auto-plan-start"
                  type="date"
                  required
                  disabled={isGenerating}
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setHasManualStartDate(true);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-plan-days">Liczba dni (1–14)</Label>
                <Input
                  id="auto-plan-days"
                  type="number"
                  min={1}
                  max={14}
                  required
                  disabled={isGenerating}
                  value={daysCount}
                  onChange={(event) => setDaysCount(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-plan-servings">Domyślne porcje</Label>
                <Input
                  id="auto-plan-servings"
                  type="number"
                  min={1}
                  max={30}
                  required
                  disabled={isGenerating}
                  value={defaultServings}
                  onChange={(event) => setDefaultServings(event.target.value)}
                />
              </div>
            </div>
            {!hasManualStartDate ? (
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {isLoadingSchedule
                  ? "Sprawdzanie pierwszego wolnego dnia dla wybranych typów posiłków..."
                  : "Domyślnie wybrano pierwszy dzień bez zaplanowanych wybranych typów posiłków."}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label>Sloty posiłków do zaplanowania</Label>
            <div className="flex flex-wrap gap-2">
              {MEAL_SLOT_ORDER.map((slot) => {
                const active = selectedSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => toggleSlot(slot)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      active
                        ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                    }`}
                  >
                    {MEAL_SLOT_LABELS[slot]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Źródło potraw</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {SOURCE_OPTIONS.map((opt) => {
                const disabled =
                  isGenerating || (opt.value === "DB_ONLY" && dishes.length === 0);
                const active = source === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSource(opt.value)}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? "border-[var(--primary)] bg-[var(--accent)]/60"
                        : "border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/50"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--foreground)]">
                      {opt.label}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="auto-plan-cuisine">Preferowana kuchnia (opcjonalnie)</Label>
              <Input
                id="auto-plan-cuisine"
                maxLength={60}
                disabled={isGenerating}
                value={cuisine}
                onChange={(event) => setCuisine(event.target.value)}
                placeholder="Np. Polska, Włoska, Dowolna"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Dieta / ograniczenia</Label>
              <div className="flex flex-wrap gap-1.5">
                {DIET_OPTIONS.map((diet) => {
                  const active = diets.includes(diet.value);
                  return (
                    <button
                      key={diet.value}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => toggleDiet(diet.value)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                        active
                          ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                          : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]"
                      }`}
                    >
                      {diet.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="auto-plan-meat-slider" className="text-xs font-semibold sm:text-sm">
                Udział mięsa i ryb w planie
              </Label>
              <Badge variant="outline" className="font-mono text-xs font-bold">
                {isStrictVege ? 0 : meatPercent}% mięsa
              </Badge>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MEAT_PERCENT_PRESETS.map((preset) => {
                const active = (isStrictVege ? 0 : meatPercent) === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={isGenerating || isStrictVege}
                    onClick={() => setMeatPercent(preset.value)}
                    className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                      active
                        ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                    }`}
                  >
                    {preset.value}% · {preset.label}
                  </button>
                );
              })}
            </div>

            <input
              id="auto-plan-meat-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={isGenerating || isStrictVege}
              value={isStrictVege ? 0 : meatPercent}
              onChange={(event) =>
                setMeatPercent(Number.parseInt(event.target.value, 10) || 0)
              }
              className="h-2 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-55"
            />

            <p className="text-[11px] text-[var(--muted-foreground)]">
              {proteinPreviewSummary}
            </p>

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Zakres udziału mięsa</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {MEAT_SCOPE_OPTIONS.map((option) => {
                    const active = meatScope === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setMeatScope(option.value)}
                        className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Ryby (w dniach bezmięsnych)</Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {FISH_PREFERENCE_OPTIONS.map((option) => {
                    const effectiveFish = isStrictVege ? "NONE" : fishPreference;
                    const active = effectiveFish === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={isGenerating || isStrictVege}
                        onClick={() => setFishPreference(option.value)}
                        className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                          active
                            ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <MeatTypesSelector
                compact
                value={allowedMeatTypes}
                onChange={setAllowedMeatTypes}
                disabled={isGenerating || isStrictVege || meatPercent === 0}
                disabledReason={
                  isStrictVege
                    ? "Wyłączone przy diecie wegetariańskiej lub wegańskiej."
                    : meatPercent === 0
                      ? "Wyłączone przy udziale mięsa 0%."
                      : undefined
                }
              />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="rule-two-days" className="text-xs sm:text-sm">
                Gotowanie zup i dań jednogarnkowych na 2 dni
              </Label>
              <Switch
                id="rule-two-days"
                disabled={isGenerating}
                checked={cookTwoDays}
                onCheckedChange={setCookTwoDays}
              />
            </div>
            {isStrictVege ? (
              <p className="text-[11px] text-emerald-800">
                Wybrana dieta wegetariańska lub wegańska wyklucza mięso i ryby (0%) oraz blokuje
                piątek rybny.
              </p>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="rule-friday" className="text-xs sm:text-sm">
                  Piątek bezmięsny / rybny
                </Label>
                <Switch
                  id="rule-friday"
                  disabled={isGenerating}
                  checked={meatlessFriday}
                  onCheckedChange={setMeatlessFriday}
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="rule-14-days" className="text-xs sm:text-sm">
                Unikaj dań z ostatnich 14 dni
              </Label>
              <Switch
                id="rule-14-days"
                disabled={isGenerating}
                checked={avoidLast14Days}
                onCheckedChange={setAvoidLast14Days}
              />
            </div>
            <div className="space-y-2 border-t border-[var(--border)]/60 pt-2.5">
              <div className="flex items-center justify-between gap-3">
                <Label
                  htmlFor="rule-skip-low-rated"
                  className="text-xs sm:text-sm"
                >
                  Pomijaj potrawy ocenione poniżej progu
                </Label>
                <Switch
                  id="rule-skip-low-rated"
                  disabled={isGenerating || source === "AI_ONLY"}
                  checked={source !== "AI_ONLY" && skipLowRated}
                  onCheckedChange={setSkipLowRated}
                />
              </div>
              {source === "AI_ONLY" ? (
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Filtr ocen dotyczy wyłącznie potraw z domowej bazy Rodziny.
                </p>
              ) : skipLowRated ? (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {MIN_RATING_THRESHOLD_OPTIONS.map((option) => {
                      const isSelected = minRatingThreshold === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => setMinRatingThreshold(option.value)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            isSelected
                              ? "border-amber-400 bg-amber-100 text-amber-950"
                              : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                          }`}
                        >
                          <Star
                            className={`h-3 w-3 ${
                              isSelected
                                ? "fill-amber-500 text-amber-600"
                                : "text-stone-400"
                            }`}
                            aria-hidden="true"
                          />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Dotyczy potraw z bazy Rodziny (pominięte poniżej{" "}
                    {minRatingThreshold} ★). Potrawy bez ocen nadal będą brane pod
                    uwagę.
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="auto-plan-notes">Dodatkowe uwagi (opcjonalnie)</Label>
            <Textarea
              id="auto-plan-notes"
              rows={2}
              maxLength={500}
              disabled={isGenerating}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Np. W środę mamy gości (6 porcji), a w sobotę coś szybkiego do 25 min..."
            />
          </div>

          {excludedVariantTitles.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 px-3 py-2 text-xs text-[var(--muted-foreground)]">
              <span>
                Pominiemy {excludedVariantTitles.length} propozycji z poprzednich
                podglądów, aby nowy plan był wyraźnie inny.
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={isGenerating}
                onClick={() => setExcludedVariantTitles([])}
              >
                Wyczyść historię
              </Button>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {isGenerating ? "Zamknij (trwa w tle)" : "Anuluj"}
            </Button>
            <Button type="submit" variant="ai" disabled={isGenerating}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {isGenerating
                ? `Układanie planu (${elapsedSeconds} s)...`
                : "Wygeneruj podgląd planu"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {planSummary ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <span className="font-semibold">Podsumowanie AI: </span>
              {planSummary}
            </div>
          ) : null}

          {draftEntries.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--foreground)]">
                  {draftProteinBalance.scopeLabel}:
                </span>
                {!isStrictVege &&
                meatPercent > 0 &&
                allowedMeatTypes.length > 0 ? (
                  <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                    Mięso:{" "}
                    {allowedMeatTypes
                      .map((mt) => MEAT_TYPE_LABELS[mt])
                      .join(", ")}
                  </span>
                ) : null}
                {source !== "AI_ONLY" && skipLowRated ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                    Min. ocena z bazy: {minRatingThreshold}+ ★
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PROTEIN_TYPE_BADGE_CLASS.MEAT}`}
                >
                  Mięsne: {draftProteinBalance.meat}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PROTEIN_TYPE_BADGE_CLASS.FISH}`}
                >
                  Rybne: {draftProteinBalance.fish}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PROTEIN_TYPE_BADGE_CLASS.VEGETARIAN}`}
                >
                  Bezmięsne: {draftProteinBalance.vegetarian}
                </span>
              </div>
            </div>
          ) : null}

          <div className="max-h-[48dvh] space-y-3 overflow-y-auto pr-1">
            {groupedByDate.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--muted-foreground)]">
                Usunięto wszystkie pozycje z podglądu.
              </p>
            ) : (
              groupedByDate.map(([dateStr, items]) => (
                <div
                  key={dateStr}
                  className="space-y-2 rounded-xl border border-[var(--border)] p-3"
                >
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    {getPolishWeekdayName(dateStr)} ({formatPolishDayMonth(dateStr)})
                  </p>
                  <div className="space-y-2">
                    {items.map((entry) => (
                      <div
                        key={entry.draftKey}
                        className="flex flex-col gap-2 rounded-lg border border-[var(--border)]/80 bg-[var(--secondary)]/30 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${MEAL_SLOT_THEME[entry.slot].badgeClass}`}
                            >
                              {MEAL_SLOT_LABELS[entry.slot]}
                            </span>
                            <Badge
                              variant={
                                entry.sourceType === "FROM_DB" ? "success" : "warning"
                              }
                            >
                              {entry.sourceType === "FROM_DB"
                                ? "Z bazy"
                                : "Nowość AI"}
                            </Badge>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${PROTEIN_TYPE_BADGE_CLASS[entry.proteinType]}`}
                            >
                              {PROTEIN_TYPE_LABELS[entry.proteinType]}
                            </span>
                            {entry.isLeftover ? (
                              <Badge variant="secondary">Dzień 2 (z wczoraj)</Badge>
                            ) : null}
                          </div>
                          <p className="font-medium text-[var(--foreground)]">
                            {entry.dishName}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {dishes.length > 0 ? (
                              <Select
                                aria-label="Podmień na potrawę z bazy"
                                className="h-8 min-w-[180px] flex-1 text-xs"
                                disabled={
                                  isGenerating ||
                                  isCommitting ||
                                  swappingDraftKey !== null
                                }
                                value={
                                  entry.sourceType === "FROM_DB"
                                    ? entry.dishId ?? ""
                                    : ""
                                }
                                onChange={(event) => {
                                  if (event.target.value) {
                                    swapDraftDishWithLibrary(
                                      entry.draftKey,
                                      event.target.value,
                                    );
                                  }
                                }}
                              >
                                <option value="">
                                  -- Podmień na inną potrawę z bazy --
                                </option>
                                {dishes.map((dish) => (
                                  <option key={dish.id} value={dish.id}>
                                    {dish.name}
                                  </option>
                                ))}
                              </Select>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(() => {
                                const slotProteinOptions =
                                  getSlotDesiredProteinOptions(entry);
                                const rawDesired =
                                  slotDesiredProtein[entry.draftKey] ?? "ANY";
                                const effectiveDesired = slotProteinOptions.some(
                                  (opt) => opt.value === rawDesired,
                                )
                                  ? rawDesired
                                  : "ANY";
                                return (
                                  <Select
                                    aria-label="Typ nowej propozycji AI"
                                    className="h-8 w-auto min-w-[132px] text-xs"
                                    disabled={
                                      isGenerating ||
                                      isCommitting ||
                                      swappingDraftKey !== null
                                    }
                                    value={effectiveDesired}
                                    onChange={(event) =>
                                      setSlotDesiredProtein((prev) => ({
                                        ...prev,
                                        [entry.draftKey]: event.target
                                          .value as DesiredProteinType,
                                      }))
                                    }
                                  >
                                    {slotProteinOptions.map((option) => (
                                      <option key={option.value} value={option.value}>
                                        Typ: {option.label}
                                      </option>
                                    ))}
                                  </Select>
                                );
                              })()}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
                                disabled={
                                  isGenerating ||
                                  isCommitting ||
                                  swappingDraftKey !== null
                                }
                                onClick={() => handleSwapSlotWithAi(entry)}
                              >
                                {swappingDraftKey === entry.draftKey ? (
                                  <>
                                    <Loader2
                                      className="h-3.5 w-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                    Losuję...
                                  </>
                                ) : (
                                  <>
                                    <RefreshCw
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Inna propozycja AI
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-1.5 py-1">
                            <button
                              type="button"
                              aria-label="Zmniejsz liczbę porcji"
                              disabled={
                                isGenerating ||
                                isCommitting ||
                                swappingDraftKey !== null
                              }
                              onClick={() =>
                                updateDraftEntry(entry.draftKey, {
                                  servings: Math.max(1, entry.servings - 1),
                                })
                              }
                              className="cursor-pointer rounded p-0.5 hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-12 text-center text-xs font-medium">
                              {entry.servings} porc.
                            </span>
                            <button
                              type="button"
                              aria-label="Zwiększ liczbę porcji"
                              disabled={
                                isGenerating ||
                                isCommitting ||
                                swappingDraftKey !== null
                              }
                              onClick={() =>
                                updateDraftEntry(entry.draftKey, {
                                  servings: Math.min(30, entry.servings + 1),
                                })
                              }
                              className="cursor-pointer rounded p-0.5 hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <Button
                            type="button"
                            variant={entry.isLeftover ? "secondary" : "outline"}
                            size="sm"
                            className="h-8 px-2 text-xs"
                            disabled={
                              isGenerating ||
                              isCommitting ||
                              swappingDraftKey !== null
                            }
                            onClick={() =>
                              updateDraftEntry(entry.draftKey, {
                                isLeftover: !entry.isLeftover,
                              })
                            }
                          >
                            {entry.isLeftover ? "Dzień 2 ✓" : "Świeże"}
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label="Usuń propozycję z planu"
                            disabled={
                              isGenerating ||
                              isCommitting ||
                              swappingDraftKey !== null
                            }
                            onClick={() => removeDraftEntry(entry.draftKey)}
                          >
                            <Trash2
                              className="h-4 w-4 text-[var(--destructive)]"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="draft-save-library" className="text-xs sm:text-sm">
                Zapisz nowe propozycje AI w domowej bazie potraw
              </Label>
              <Switch
                id="draft-save-library"
                disabled={isGenerating || isCommitting || swappingDraftKey !== null}
                checked={saveNewDishesToLibrary}
                onCheckedChange={(checked) => {
                  setSaveNewDishesToLibrary(checked);
                  if (!checked) {
                    setExpandNewDishInstructions(false);
                  }
                }}
              />
            </div>
            {uniqueNewAiDishesCount > 0 ? (
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="draft-expand-instructions" className="text-xs sm:text-sm">
                    Wygeneruj szczegółowe przepisy AI dla nowych potraw
                  </Label>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Osobne zapytania AI rozwiną opis krok po kroku dla {uniqueNewAiDishesCount}{" "}
                    nowych potraw dokładnie pod ich składniki (bez ich zmiany). Zapis potrwa
                    dłużej.
                  </p>
                </div>
                <Switch
                  id="draft-expand-instructions"
                  disabled={
                    !saveNewDishesToLibrary ||
                    isCommitting ||
                    isGenerating ||
                    swappingDraftKey !== null
                  }
                  checked={saveNewDishesToLibrary && expandNewDishInstructions}
                  onCheckedChange={setExpandNewDishInstructions}
                />
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="draft-overwrite" className="text-xs sm:text-sm">
                Zastąp istniejące posiłki w tych samych slotach
              </Label>
              <Switch
                id="draft-overwrite"
                disabled={isGenerating || isCommitting || swappingDraftKey !== null}
                checked={overwriteExistingSlots}
                onCheckedChange={setOverwriteExistingSlots}
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              disabled={isCommitting || isGenerating || swappingDraftKey !== null}
              onClick={() => {
                clearStoredJobId();
                setExcludedVariantTitles((prev) =>
                  dedupeTitles(
                    [
                      ...prev,
                      ...Object.values(slotExcludedTitles).flat(),
                      ...draftEntries.map((item) => item.dishName),
                    ],
                    50,
                  ),
                );
                setSlotExcludedTitles({});
                setSlotDesiredProtein({});
                setSwappingDraftKey(null);
                setStep("config");
                setError(null);
                onBackgroundStatusChangeRef.current?.(null);
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Wróć do konfiguracji
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant="outline"
                disabled={
                  isCommitting ||
                  isGenerating ||
                  swappingDraftKey !== null ||
                  draftEntries.length === 0
                }
                onClick={handleRegenerateVariant}
              >
                <RefreshCw
                  className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {isGenerating
                  ? `Losuję inny wariant (${elapsedSeconds} s)...`
                  : "Wylosuj inny wariant"}
              </Button>
              <Button
                type="button"
                disabled={
                  isCommitting ||
                  isGenerating ||
                  swappingDraftKey !== null ||
                  draftEntries.length === 0
                }
                onClick={handleCommitDraft}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {isCommitting
                  ? saveNewDishesToLibrary &&
                    expandNewDishInstructions &&
                    uniqueNewAiDishesCount > 0
                    ? "Rozwijanie przepisów AI i zapisywanie..."
                    : "Zapisywanie planu..."
                  : "Zatwierdź i wpisz do kalendarza"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
