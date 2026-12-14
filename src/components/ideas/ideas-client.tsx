"use client";

import * as React from "react";
import Link from "next/link";
import type { DishCategory, MealSlot } from "@prisma/client";
import {
  BookmarkCheck,
  BookmarkPlus,
  CalendarPlus,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Globe,
  RefreshCw,
  Refrigerator,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import {
  isVegetarianOrVeganDiets,
  MEAT_TYPE_LABELS,
  type MeatType,
} from "@/lib/ai/meal-plan-protein";
import { MeatTypesSelector } from "@/components/shared/meat-types-selector";
import {
  COOKING_METHOD_OPTIONS,
  DIET_OPTIONS,
  DIFFICULTY_OPTIONS,
  DISH_CATEGORY_LABELS,
  INGREDIENT_UNIT_LABELS,
  MEAL_SLOT_LABELS,
  MEAL_SLOT_ORDER,
} from "@/lib/labels";
import { DISH_CATEGORY_THEME } from "@/lib/ui-theme";
import { isSafeHttpUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { IngredientDto } from "@/components/dishes/types";

type IdeasMode = "INGREDIENTS" | "TASTE_DISCOVERY";

interface IdeaItemDto {
  name: string;
  description: string;
  matchReason: string | null;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number;
  difficultyLabel: string;
  instructions: string;
  tags: string[];
  ingredients: IngredientDto[];
  searchLinks: {
    google: string;
    kwestiaSmaku: string;
    aniaGotuje: string;
  };
  verifiedSourceUrl: string | null;
}

interface WebSourceDto {
  title: string;
  url: string;
}

interface IdeasApiResponse {
  jobId?: string;
  activeJobId?: string;
  status?: "PENDING" | "COMPLETED" | "FAILED";
  ideas?: IdeaItemDto[];
  webSources?: WebSourceDto[];
  webSearchFallbackUsed?: boolean;
  model?: string;
  usedTasteProfile?: boolean;
  error?: string;
}

const IDEAS_JOB_STORAGE_KEY = "meal-planner-active-ideas-job-id";
const POLL_INTERVAL_MS = 2500;

async function readJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    const raw = await response.text();
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const CUISINE_PRESETS = [
  "",
  "Polska",
  "Włoska",
  "Azjatycka",
  "Śródziemnomorska",
  "Meksykańska",
  "Bliskowschodnia",
] as const;

const PREP_TIME_OPTIONS = [
  { value: "", label: "Bez limitu" },
  { value: "15", label: "Do 15 minut" },
  { value: "30", label: "Do 30 minut" },
  { value: "45", label: "Do 45 minut" },
  { value: "60", label: "Do 60 minut" },
  { value: "90", label: "Do 90 minut" },
] as const;

function mapCategoryToSlot(category: DishCategory): MealSlot {
  switch (category) {
    case "BREAKFAST":
      return "BREAKFAST";
    case "SOUP":
      return "SOUP";
    case "DINNER":
      return "DINNER";
    case "SNACK_DESSERT":
      return "SNACK";
    default:
      return "MAIN";
  }
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function IdeasClient({
  familyDishCount,
  defaultDiets,
  defaultServings,
  defaultAllowedMeatTypes = [],
}: {
  familyDishCount: number;
  defaultDiets: readonly string[];
  defaultServings: number;
  defaultAllowedMeatTypes?: readonly MeatType[];
}) {
  const [mode, setMode] = React.useState<IdeasMode>("INGREDIENTS");
  const [cuisine, setCuisine] = React.useState("");
  const [diets, setDiets] = React.useState<string[]>(() =>
    defaultDiets.length > 0 ? [...defaultDiets] : ["STANDARD"],
  );
  const [allowedMeatTypes, setAllowedMeatTypes] = React.useState<MeatType[]>(
    () => [...defaultAllowedMeatTypes],
  );
  const [mealType, setMealType] = React.useState<string>("ANY");
  const [maxPrepTime, setMaxPrepTime] = React.useState<string>("");
  const [ingredientsOrCraving, setIngredientsOrCraving] = React.useState("");

  const [difficulty, setDifficulty] = React.useState("ANY");
  const [cookingMethod, setCookingMethod] = React.useState("ANY");
  const [useFamilyTasteProfile, setUseFamilyTasteProfile] = React.useState(
    familyDishCount > 0,
  );
  const [useWebSearch, setUseWebSearch] = React.useState(false);

  const [filtersExpanded, setFiltersExpanded] = React.useState(true);
  const [isLoading, setIsLoading] = React.useState(false);
  const [activeJobId, setActiveJobId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [ideas, setIdeas] = React.useState<IdeaItemDto[]>([]);
  const [webSources, setWebSources] = React.useState<WebSourceDto[]>([]);
  const [webSearchFallbackUsed, setWebSearchFallbackUsed] = React.useState(false);
  const [usedModel, setUsedModel] = React.useState<string | null>(null);
  const [seenTitles, setSeenTitles] = React.useState<string[]>([]);
  const pendingLoadMoreRef = React.useRef(false);

  // Map idea index -> saved dishId
  const [savedDishIds, setSavedDishIds] = React.useState<Record<number, string>>({});
  const [savingIndex, setSavingIndex] = React.useState<number | null>(null);

  // Calendar modal state
  const [calendarIdeaIndex, setCalendarIdeaIndex] = React.useState<number | null>(null);
  const [calendarDate, setCalendarDate] = React.useState(getTodayDateString);
  const [calendarSlot, setCalendarSlot] = React.useState<MealSlot>("MAIN");
  const [calendarServings, setCalendarServings] = React.useState(() =>
    String(defaultServings),
  );
  const [isAddingToCalendar, setIsAddingToCalendar] = React.useState(false);
  const [calendarSuccess, setCalendarSuccess] = React.useState<string | null>(null);

  const isStrictVege = isVegetarianOrVeganDiets(diets);

  function toggleDiet(value: string) {
    setDiets((prev) => {
      if (value === "STANDARD") {
        return ["STANDARD"];
      }
      const withoutStandard = prev.filter((item) => item !== "STANDARD");
      if (withoutStandard.includes(value)) {
        const next = withoutStandard.filter((item) => item !== value);
        return next.length === 0 ? ["STANDARD"] : next;
      }
      return [...withoutStandard, value];
    });
  }

  const clearStoredJobId = React.useCallback(() => {
    try {
      window.sessionStorage.removeItem(IDEAS_JOB_STORAGE_KEY);
    } catch {
      // Ignore storage failures in private browsing
    }
  }, []);

  const persistJobId = React.useCallback((jobId: string) => {
    try {
      window.sessionStorage.setItem(IDEAS_JOB_STORAGE_KEY, jobId);
    } catch {
      // Ignore storage failures in private browsing
    }
  }, []);

  // Resume active background ideas job after page reload or iOS backgrounding
  React.useEffect(() => {
    let cancelled = false;

    async function checkActiveJob() {
      let storedJobId: string | null = null;
      try {
        storedJobId = window.sessionStorage.getItem(IDEAS_JOB_STORAGE_KEY);
      } catch {
        storedJobId = null;
      }

      if (storedJobId) {
        if (!cancelled) {
          setActiveJobId(storedJobId);
          setIsLoading(true);
        }
        return;
      }

      try {
        const response = await fetch("/api/ai/ideas", { cache: "no-store" });
        const data = await readJsonSafely<{ activeJob?: { jobId: string } | null }>(
          response,
        );
        if (!cancelled && response.ok && data?.activeJob?.jobId) {
          persistJobId(data.activeJob.jobId);
          setActiveJobId(data.activeJob.jobId);
          setIsLoading(true);
        }
      } catch {
        // Ignore silent background check failures
      }
    }

    void checkActiveJob();

    return () => {
      cancelled = true;
    };
  }, [persistJobId]);

  React.useEffect(() => {
    if (!activeJobId) {
      return;
    }

    let cancelled = false;
    let inFlight = false;

    async function pollJobStatus() {
      if (cancelled || inFlight || !activeJobId) {
        return;
      }
      inFlight = true;
      try {
        const response = await fetch(
          `/api/ai/ideas/${encodeURIComponent(activeJobId)}`,
          { cache: "no-store" },
        );
        const data = await readJsonSafely<IdeasApiResponse>(response);

        if (cancelled) {
          return;
        }

        if (response.status === 404) {
          clearStoredJobId();
          setActiveJobId(null);
          setIsLoading(false);
          setError(data?.error ?? "Nie znaleziono zadania generowania pomysłów.");
          return;
        }

        if (!response.ok || !data) {
          // Transient gateway/network issue: keep polling
          return;
        }

        if (data.status === "PENDING") {
          return;
        }

        clearStoredJobId();
        setActiveJobId(null);
        setIsLoading(false);

        if (data.status === "FAILED" || !data.ideas) {
          setError(data.error ?? "Nie udało się wygenerować propozycji posiłków.");
          return;
        }

        const isLoadMore = pendingLoadMoreRef.current;
        pendingLoadMoreRef.current = false;

        setIdeas(data.ideas);
        setWebSources(data.webSources ?? []);
        setWebSearchFallbackUsed(Boolean(data.webSearchFallbackUsed));
        setUsedModel(data.model ?? null);
        setSavedDishIds({});
        setFiltersExpanded(false);

        const newTitles = data.ideas.map((item) => item.name);
        setSeenTitles((prev) => {
          const base = isLoadMore ? prev : [];
          const combined = [...base, ...newTitles];
          return Array.from(new Set(combined)).slice(-30);
        });
      } catch {
        // Tolerate offline / suspended tab errors during polling
      } finally {
        inFlight = false;
      }
    }

    void pollJobStatus();
    const intervalId = window.setInterval(() => {
      void pollJobStatus();
    }, POLL_INTERVAL_MS);

    function handleResume() {
      if (document.visibilityState === "visible") {
        void pollJobStatus();
      }
    }

    window.addEventListener("focus", handleResume);
    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [activeJobId, clearStoredJobId]);

  async function runGeneration(isLoadMore: boolean) {
    setError(null);
    setCalendarSuccess(null);
    setIsLoading(true);
    pendingLoadMoreRef.current = isLoadMore;

    const excludeTitles = isLoadMore ? seenTitles.slice(-30) : [];

    try {
      const response = await fetch("/api/ai/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          cuisine: cuisine.trim(),
          diets,
          allowedMeatTypes: isStrictVege ? [] : allowedMeatTypes,
          mealType,
          maxPrepTimeMinutes: maxPrepTime ? Number.parseInt(maxPrepTime, 10) : null,
          ingredientsOrCraving:
            mode === "INGREDIENTS" ? ingredientsOrCraving.trim() : "",
          difficulty,
          cookingMethod,
          useFamilyTasteProfile:
            mode === "TASTE_DISCOVERY" && familyDishCount > 0
              ? useFamilyTasteProfile
              : false,
          useWebSearch,
          excludeTitles,
        }),
      });

      const data = await readJsonSafely<IdeasApiResponse>(response);

      if (response.status === 409 && data?.activeJobId) {
        persistJobId(data.activeJobId);
        setActiveJobId(data.activeJobId);
        return;
      }

      if (response.ok && data?.jobId) {
        persistJobId(data.jobId);
        setActiveJobId(data.jobId);
        return;
      }

      if (!response.ok || !data?.ideas) {
        setIsLoading(false);
        setError(
          data?.error ??
            `Nie udało się wygenerować propozycji posiłków (HTTP ${response.status}).`,
        );
        return;
      }

      setIdeas(data.ideas);
      setWebSources(data.webSources ?? []);
      setWebSearchFallbackUsed(Boolean(data.webSearchFallbackUsed));
      setUsedModel(data.model ?? null);
      setSavedDishIds({});
      setFiltersExpanded(false);
      setIsLoading(false);

      const newTitles = data.ideas.map((item) => item.name);
      setSeenTitles((prev) => {
        const base = isLoadMore ? prev : [];
        const combined = [...base, ...newTitles];
        return Array.from(new Set(combined)).slice(-30);
      });
    } catch {
      setIsLoading(false);
      setError("Błąd połączenia z serwerem podczas wywołania AI.");
    }
  }

  async function saveIdeaToDishes(index: number): Promise<string | null> {
    const existingId = savedDishIds[index];
    if (existingId) {
      return existingId;
    }

    const idea = ideas[index];
    if (!idea) {
      return null;
    }

    const response = await fetch("/api/dishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: idea.name,
        category: idea.category,
        defaultServings: idea.defaultServings,
        prepTimeMinutes: idea.prepTimeMinutes,
        instructions: idea.instructions,
        sourceUrl:
          idea.verifiedSourceUrl && isSafeHttpUrl(idea.verifiedSourceUrl)
            ? idea.verifiedSourceUrl
            : null,
        tags: idea.tags,
        ingredients: idea.ingredients,
      }),
    });

    const data = (await response.json()) as { dish?: { id: string }; error?: string };
    if (!response.ok || !data.dish) {
      throw new Error(data.error ?? "Nie udało się zapisać potrawy do bazy.");
    }

    const createdId = data.dish.id;
    setSavedDishIds((prev) => ({ ...prev, [index]: createdId }));
    return createdId;
  }

  async function handleSaveDishClick(index: number) {
    setError(null);
    setSavingIndex(index);
    try {
      await saveIdeaToDishes(index);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nie udało się zapisać potrawy do bazy.",
      );
    } finally {
      setSavingIndex(null);
    }
  }

  function openCalendarModal(index: number) {
    const idea = ideas[index];
    if (!idea) {
      return;
    }
    setCalendarIdeaIndex(index);
    setCalendarSlot(mapCategoryToSlot(idea.category));
    setCalendarServings(String(idea.defaultServings));
  }

  async function handleConfirmAddToCalendar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (calendarIdeaIndex === null) {
      return;
    }
    const idea = ideas[calendarIdeaIndex];
    if (!idea) {
      return;
    }

    setError(null);
    setIsAddingToCalendar(true);
    try {
      const dishId = await saveIdeaToDishes(calendarIdeaIndex);
      if (!dishId) {
        throw new Error("Nie udało się zapisać potrawy.");
      }

      const servingsNum = Number.parseInt(calendarServings, 10);
      const response = await fetch("/api/meal-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId,
          date: calendarDate,
          slot: calendarSlot,
          servings:
            Number.isFinite(servingsNum) && servingsNum >= 1 && servingsNum <= 30
              ? servingsNum
              : idea.defaultServings,
        }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Nie udało się dodać potrawy do kalendarza.");
      }

      setCalendarIdeaIndex(null);
      setCalendarSuccess(
        `Dodano „${idea.name}” do kalendarza na dzień ${calendarDate} (${MEAL_SLOT_LABELS[calendarSlot]}).`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nie udało się dodać posiłku do kalendarza.",
      );
    } finally {
      setIsAddingToCalendar(false);
    }
  }

  const filterSummaryParts = React.useMemo(() => {
    const parts: string[] = [
      mode === "INGREDIENTS" ? "Ze składników" : "Pod Twój gust",
    ];
    if (mealType !== "ANY") {
      parts.push(DISH_CATEGORY_LABELS[mealType as DishCategory] ?? mealType);
    }
    if (maxPrepTime) {
      parts.push(`do ${maxPrepTime} min`);
    }
    if (cuisine) {
      parts.push(`kuchnia ${cuisine.toLowerCase()}`);
    }
    if (!isStrictVege && allowedMeatTypes.length > 0) {
      parts.push(
        `mięso: ${allowedMeatTypes.map((mt) => MEAT_TYPE_LABELS[mt]).join(", ")}`,
      );
    }
    return parts;
  }, [mode, mealType, maxPrepTime, cuisine, isStrictVege, allowedMeatTypes]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Generator Pomysłów AI
        </h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Nie wiesz co ugotować? Wykorzystaj składniki z lodówki lub pozwól AI zaproponować
          coś pod Twój gust i czas.
        </p>
      </div>

      {/* Zwijany pasek podsumowania filtrów (pojawia się po wygenerowaniu wyników) */}
      {!filtersExpanded && ideas.length > 0 ? (
        <Card className="border-emerald-200/80 bg-[var(--accent)]/40">
          <CardContent className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--primary)] shadow-xs ring-1 ring-emerald-200/80">
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                  Aktywne kryteria
                </p>
                <p className="truncate text-sm font-medium text-[var(--foreground)]">
                  {filterSummaryParts.join(" · ")}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFiltersExpanded(true)}
              >
                Zmień kryteria
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ai"
                size="sm"
                disabled={isLoading}
                onClick={() => runGeneration(true)}
              >
                <RefreshCw
                  className={cn("h-4 w-4", isLoading && "animate-spin")}
                  aria-hidden="true"
                />
                Wyszukaj inne
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Formularz trybów i filtrów */}
      {filtersExpanded ? (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Wybierz tryb inspiracji
              </span>
              {ideas.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFiltersExpanded(false)}
                  className="h-7 px-2 text-xs"
                >
                  Zwiń filtry
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[var(--secondary)] p-1.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("INGREDIENTS")}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
                  mode === "INGREDIENTS"
                    ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                <Refrigerator className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                Mam składniki / ochotę
              </button>
              <button
                type="button"
                onClick={() => setMode("TASTE_DISCOVERY")}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
                  mode === "TASTE_DISCOVERY"
                    ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                <Wand2 className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                Zaproponuj coś, co mi posmakuje
              </button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {mode === "INGREDIENTS" ? (
              <div className="space-y-1.5">
                <Label htmlFor="ideas-ingredients">
                  Składniki w lodówce / na co mam ochotę
                </Label>
                <Textarea
                  id="ideas-ingredients"
                  rows={3}
                  maxLength={500}
                  value={ingredientsOrCraving}
                  onChange={(event) => setIngredientsOrCraving(event.target.value)}
                  placeholder="Np. pierś z kurczaka, cukinia, śmietanka, ryż albo coś rozgrzewającego z pomidorami..."
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ideas-difficulty">Poziom skomplikowania</Label>
                    <Select
                      id="ideas-difficulty"
                      value={difficulty}
                      onChange={(event) => setDifficulty(event.target.value)}
                    >
                      {DIFFICULTY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ideas-method">Sposób przyrządzania</Label>
                    <Select
                      id="ideas-method"
                      value={cookingMethod}
                      onChange={(event) => setCookingMethod(event.target.value)}
                    >
                      {COOKING_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-4">
                  <div className="space-y-1">
                    <Label htmlFor="ideas-taste-switch" className="text-sm font-semibold">
                      Bazuj na moich smakach (z domowej bazy potraw)
                    </Label>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {familyDishCount > 0
                        ? `AI przeanalizuje zapisane potrawy Rodziny (${familyDishCount}) i zaproponuje nowe dania o podobnym profilu smakowym.`
                        : "Dodaj najpierw co najmniej 1 potrawę do bazy, aby włączyć dopasowanie do smaków Rodziny."}
                    </p>
                  </div>
                  <Switch
                    id="ideas-taste-switch"
                    checked={familyDishCount > 0 && useFamilyTasteProfile}
                    disabled={familyDishCount === 0}
                    onCheckedChange={setUseFamilyTasteProfile}
                  />
                </div>
              </div>
            )}

            {/* Wspólne filtry */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ideas-meal-type">Typ posiłku</Label>
                <Select
                  id="ideas-meal-type"
                  value={mealType}
                  onChange={(event) => setMealType(event.target.value)}
                >
                  <option value="ANY">Dowolny</option>
                  {(Object.keys(DISH_CATEGORY_LABELS) as DishCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {DISH_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ideas-max-time">Maks. czas przygotowania</Label>
                <Select
                  id="ideas-max-time"
                  value={maxPrepTime}
                  onChange={(event) => setMaxPrepTime(event.target.value)}
                >
                  {PREP_TIME_OPTIONS.map((opt) => (
                    <option key={opt.value || "any"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ideas-cuisine">Kuchnia (opcjonalnie)</Label>
                <Select
                  id="ideas-cuisine"
                  value={cuisine}
                  onChange={(event) => setCuisine(event.target.value)}
                >
                  {CUISINE_PRESETS.map((preset) => (
                    <option key={preset || "any"} value={preset}>
                      {preset || "Dowolna"}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Dieta / ograniczenia</Label>
              <div className="flex flex-wrap gap-2">
                {DIET_OPTIONS.map((diet) => {
                  const isSelected = diets.includes(diet.value);
                  return (
                    <button
                      key={diet.value}
                      type="button"
                      onClick={() => toggleDiet(diet.value)}
                      className={cn(
                        "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                        isSelected
                          ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                          : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                      )}
                    >
                      {diet.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <MeatTypesSelector
              value={allowedMeatTypes}
              onChange={setAllowedMeatTypes}
              disabled={isLoading || isStrictVege}
              disabledReason={
                isStrictVege
                  ? "Wyłączone przy diecie wegetariańskiej lub wegańskiej (zapisane preferencje pozostają zachowane)."
                  : undefined
              }
            />

            <div className="flex items-start justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-4">
              <div className="space-y-1">
                <Label
                  htmlFor="ideas-web-search"
                  className="flex items-center gap-1.5 text-sm font-semibold"
                >
                  <Globe className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                  Szukaj konkretnych przepisów w internecie (Web Search)
                </Label>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Domyślnie wyłączone. Gdy włączone, AI spróbuje dołączyć bezpośrednie linki do
                  przepisów (z bezpiecznym fallbackiem, jeśli wybrany model nie wspiera wyszukiwania).
                </p>
              </div>
              <Switch
                id="ideas-web-search"
                checked={useWebSearch}
                onCheckedChange={setUseWebSearch}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="ai"
                size="lg"
                disabled={isLoading}
                onClick={() => runGeneration(false)}
                className="w-full sm:w-auto"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {isLoading ? "Szukanie pomysłów..." : "Wygeneruj 5 pomysłów"}
              </Button>
              {usedModel ? (
                <span className="text-xs text-[var(--muted-foreground)]">
                  Model: <code className="font-mono">{usedModel}</code>
                </span>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {calendarSuccess ? (
        <Alert variant="success">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{calendarSuccess}</span>
            <Link href="/plan" className="font-semibold underline">
              Zobacz kalendarz
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {webSearchFallbackUsed ? (
        <Alert variant="warning">
          <AlertTitle>Wyszukiwanie w sieci niedostępne dla tego modelu</AlertTitle>
          <AlertDescription>
            Wybrany model nie obsługuje narzędzia Web Search — wygenerowano 5 propozycji wraz z
            pewnymi linkami wyszukiwania (Google, Kwestia Smaku, AniaGotuje).
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Skeleton ładowania AI */}
      {isLoading ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--muted-foreground)]">
            <Sparkles className="h-4 w-4 animate-pulse text-[var(--primary)]" aria-hidden="true" />
            AI dobiera 5 propozycji dla Waszej Rodziny...
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <Card key={idx} className="overflow-hidden">
                <Skeleton className="h-1.5 w-full rounded-none" />
                <div className="space-y-4 p-6">
                  <div className="flex gap-2">
                    <Skeleton className="h-6 w-24 rounded-full" />
                    <Skeleton className="h-6 w-16 rounded-full" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-7 w-3/4" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Lista 5 propozycji */}
      {!isLoading && ideas.length > 0 ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {ideas.map((idea, index) => {
              const savedId = savedDishIds[index];
              const isSaving = savingIndex === index;
              const safeDirectUrl =
                idea.verifiedSourceUrl && isSafeHttpUrl(idea.verifiedSourceUrl)
                  ? idea.verifiedSourceUrl
                  : null;
              const catTheme = DISH_CATEGORY_THEME[idea.category];
              const CatIcon = catTheme.icon;

              return (
                <Card
                  key={`${idea.name}-${index}`}
                  className="flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <div className={cn("h-1.5 w-full", catTheme.topBarClass)} />
                    <CardHeader className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            catTheme.badgeClass,
                          )}
                        >
                          <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {DISH_CATEGORY_LABELS[idea.category]}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                          {idea.prepTimeMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground)]">
                          <Users className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                          {idea.defaultServings} porcje
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--foreground)]">
                          <ChefHat className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                          {idea.difficultyLabel}
                        </span>
                      </div>

                      <CardTitle className="font-display text-xl font-bold leading-snug sm:text-2xl">
                        {idea.name}
                      </CardTitle>
                      <CardDescription className="text-sm leading-relaxed text-[var(--foreground)]/85">
                        {idea.description}
                      </CardDescription>

                      {idea.matchReason ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                          <span className="font-semibold">Dopasowanie do Waszych smaków: </span>
                          {idea.matchReason}
                        </div>
                      ) : null}
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                          Składniki ({idea.ingredients.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {idea.ingredients.map((ing, ingIdx) => (
                            <span
                              key={`${ing.name}-${ingIdx}`}
                              className="rounded-lg border border-[var(--border)]/70 bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--foreground)]"
                            >
                              {ing.name}{" "}
                              <span className="tabular-nums text-[var(--muted-foreground)]">
                                ({ing.amount} {INGREDIENT_UNIT_LABELS[ing.unit]})
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                          Skrócony przepis
                        </p>
                        <div className="max-h-44 overflow-y-auto whitespace-pre-line rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3.5 text-xs leading-relaxed text-[var(--foreground)]">
                          {idea.instructions}
                        </div>
                      </div>

                      {/* Hybrydowe linki do przepisów */}
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                          Znajdź inspiracje i przepisy
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {safeDirectUrl ? (
                            <a
                              href={safeDirectUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              Bezpośredni przepis
                            </a>
                          ) : null}
                          <a
                            href={idea.searchLinks.google}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Google
                          </a>
                          <a
                            href={idea.searchLinks.kwestiaSmaku}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Kwestia Smaku
                          </a>
                          <a
                            href={idea.searchLinks.aniaGotuje}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            AniaGotuje
                          </a>
                        </div>
                      </div>
                    </CardContent>
                  </div>

                  <CardFooter className="grid grid-cols-1 gap-2 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
                    {savedId ? (
                      <Link href={`/dishes/${savedId}`} className="w-full">
                        <Button type="button" variant="secondary" size="sm" className="w-full">
                          <BookmarkCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          Zapisano (otwórz)
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => handleSaveDishClick(index)}
                        className="w-full"
                      >
                        <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                        {isSaving ? "Zapisywanie..." : "Zapisz do bazy potraw"}
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => openCalendarModal(index)}
                      className="w-full"
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      Dodaj do kalendarza
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {webSources.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Źródła znalezione w internecie (Web Search)</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {webSources
                  .filter((src) => isSafeHttpUrl(src.url))
                  .map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--primary)] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="max-w-xs truncate">{src.title}</span>
                    </a>
                  ))}
              </CardContent>
            </Card>
          ) : null}

          <div className="flex justify-center pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isLoading}
              onClick={() => runGeneration(true)}
            >
              <RefreshCw
                className={cn("h-4 w-4", isLoading && "animate-spin")}
                aria-hidden="true"
              />
              {isLoading ? "Wyszukiwanie innych..." : "Wyszukaj inne"}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Modal dodania do kalendarza */}
      <Dialog
        open={calendarIdeaIndex !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCalendarIdeaIndex(null);
          }
        }}
        title="Dodaj pomysł do kalendarza"
        description={
          calendarIdeaIndex !== null && ideas[calendarIdeaIndex]
            ? `Potrawa „${ideas[calendarIdeaIndex]?.name}” zostanie zapisana w bazie Rodziny i wpisana do planu.`
            : undefined
        }
      >
        <form onSubmit={handleConfirmAddToCalendar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="idea-calendar-date">Data</Label>
            <Input
              id="idea-calendar-date"
              type="date"
              required
              value={calendarDate}
              onChange={(event) => setCalendarDate(event.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="idea-calendar-slot">Posiłek (slot)</Label>
              <Select
                id="idea-calendar-slot"
                value={calendarSlot}
                onChange={(event) => setCalendarSlot(event.target.value as MealSlot)}
              >
                {MEAL_SLOT_ORDER.map((slot) => (
                  <option key={slot} value={slot}>
                    {MEAL_SLOT_LABELS[slot]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="idea-calendar-servings">Liczba porcji</Label>
              <Input
                id="idea-calendar-servings"
                type="number"
                min={1}
                max={30}
                required
                value={calendarServings}
                onChange={(event) => setCalendarServings(event.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCalendarIdeaIndex(null)}
            >
              Anuluj
            </Button>
            <Button type="submit" disabled={isAddingToCalendar}>
              {isAddingToCalendar ? "Dodawanie..." : "Zapisz w kalendarzu"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
