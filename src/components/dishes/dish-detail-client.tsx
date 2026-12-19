"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  DISH_CATEGORY_LABELS,
  INGREDIENT_UNIT_LABELS,
  SHOPPING_CATEGORY_LABELS,
} from "@/lib/labels";
import {
  formatPolishAverageScore,
  formatRatingsCountLabel,
  type DishRatingItemDto,
  type DishRatingScore,
  type DishRatingSummary,
} from "@/lib/dish-ratings";
import { DISH_CATEGORY_THEME } from "@/lib/ui-theme";
import { isSafeHttpUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { DishFormClient } from "@/components/dishes/dish-form-client";
import { DishEnrichDialog } from "@/components/dishes/dish-enrich-dialog";
import {
  StarRatingDisplay,
  StarRatingInput,
  StarRatingRow,
} from "@/components/shared/star-rating";
import type {
  DishDto,
  DishEnrichSuggestionDto,
} from "@/components/dishes/types";

interface DishDetailClientProps {
  initialDish: DishDto;
  currentUserId: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) {
    return "?";
  }
  const last = parts[parts.length - 1];
  if (parts.length === 1 || !last) {
    return first.slice(0, 2).toUpperCase();
  }
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function formatScaledAmount(
  amount: number,
  displayServings: number,
  defaultServings: number,
): string {
  const baseServings = Math.max(defaultServings, 1);
  const scaled = (amount * displayServings) / baseServings;
  const rounded = Math.round(scaled * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString("pl-PL", { maximumFractionDigits: 2 });
}

export function DishDetailClient({
  initialDish,
  currentUserId,
}: DishDetailClientProps) {
  const router = useRouter();
  const [dish, setDish] = React.useState<DishDto>(initialDish);
  const [isEditing, setIsEditing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [isSavingRating, setIsSavingRating] = React.useState(false);

  // Local cooking-mode helpers (no DB mutations)
  const [displayServings, setDisplayServings] = React.useState(
    initialDish.defaultServings,
  );
  const [checkedIngredientKeys, setCheckedIngredientKeys] = React.useState<string[]>(
    [],
  );

  React.useEffect(() => {
    setDisplayServings(dish.defaultServings);
    setCheckedIngredientKeys([]);
  }, [dish.id, dish.defaultServings]);

  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isEnriching, setIsEnriching] = React.useState(false);
  const [enrichDialogOpen, setEnrichDialogOpen] = React.useState(false);
  const [enrichSuggestion, setEnrichSuggestion] =
    React.useState<DishEnrichSuggestionDto | null>(null);
  const [enrichModel, setEnrichModel] = React.useState<string | null>(null);
  const [isApplyingEnrich, setIsApplyingEnrich] = React.useState(false);

  const safeSourceUrl =
    dish.sourceUrl && isSafeHttpUrl(dish.sourceUrl) ? dish.sourceUrl : null;

  function toggleIngredientChecked(key: string) {
    setCheckedIngredientKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function handleSaveRating(score: DishRatingScore) {
    setError(null);
    setSuccessMessage(null);
    setIsSavingRating(true);
    try {
      const response = await fetch(
        `/api/dishes/${encodeURIComponent(dish.id)}/rating`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ score }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        ratingSummary?: DishRatingSummary;
        ratings?: DishRatingItemDto[];
        error?: string;
      } | null;

      if (!response.ok || !data?.ratingSummary) {
        setError(data?.error ?? "Nie udało się zapisać oceny potrawy.");
        return;
      }

      setDish((prev) => ({
        ...prev,
        ratingSummary: data.ratingSummary as DishRatingSummary,
        ratings: Array.isArray(data.ratings) ? data.ratings : prev.ratings,
      }));
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem podczas zapisywania oceny.");
    } finally {
      setIsSavingRating(false);
    }
  }

  async function handleDeleteRating() {
    setError(null);
    setSuccessMessage(null);
    setIsSavingRating(true);
    try {
      const response = await fetch(
        `/api/dishes/${encodeURIComponent(dish.id)}/rating`,
        {
          method: "DELETE",
        },
      );
      const data = (await response.json().catch(() => null)) as {
        ratingSummary?: DishRatingSummary;
        ratings?: DishRatingItemDto[];
        error?: string;
      } | null;

      if (!response.ok || !data?.ratingSummary) {
        setError(data?.error ?? "Nie udało się usunąć oceny potrawy.");
        return;
      }

      setDish((prev) => ({
        ...prev,
        ratingSummary: data.ratingSummary as DishRatingSummary,
        ratings: Array.isArray(data.ratings) ? data.ratings : prev.ratings,
      }));
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem podczas usuwania oceny.");
    } finally {
      setIsSavingRating(false);
    }
  }

  async function handleAiEnrich() {
    setError(null);
    setSuccessMessage(null);
    setIsEnriching(true);

    try {
      const response = await fetch("/api/ai/dishes/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dish.name,
          category: dish.category,
          defaultServings: dish.defaultServings,
        }),
      });
      const data = (await response.json()) as {
        suggestion?: DishEnrichSuggestionDto;
        model?: string;
        error?: string;
      };
      if (!response.ok || !data.suggestion) {
        setError(data.error ?? "Nie udało się wygenerować propozycji AI.");
        return;
      }

      setEnrichSuggestion(data.suggestion);
      setEnrichModel(data.model ?? null);
      setEnrichDialogOpen(true);
    } catch {
      setError("Błąd połączenia z serwerem podczas wywołania AI.");
    } finally {
      setIsEnriching(false);
    }
  }

  async function handleApplyAndSaveEnrich(suggestion: DishEnrichSuggestionDto) {
    setError(null);
    setIsApplyingEnrich(true);

    const mergedTags = [...dish.tags];
    for (const newTag of suggestion.tags) {
      if (
        !mergedTags.some((t) => t.toLowerCase() === newTag.toLowerCase()) &&
        mergedTags.length < 20
      ) {
        mergedTags.push(newTag);
      }
    }

    try {
      const response = await fetch(`/api/dishes/${encodeURIComponent(dish.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dish.name,
          category: dish.category,
          defaultServings: suggestion.defaultServings,
          prepTimeMinutes: suggestion.prepTimeMinutes,
          instructions: suggestion.instructions,
          sourceUrl: dish.sourceUrl,
          tags: mergedTags,
          ingredients: suggestion.ingredients,
        }),
      });
      const data = (await response.json()) as { dish?: DishDto; error?: string };
      if (!response.ok || !data.dish) {
        setError(data.error ?? "Nie udało się zapisać propozycji AI.");
        return;
      }

      setDish(data.dish);
      setEnrichDialogOpen(false);
      setSuccessMessage("Zapisano składniki i przepis wygenerowane przez AI.");
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem podczas zapisu.");
    } finally {
      setIsApplyingEnrich(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/dishes/${encodeURIComponent(dish.id)}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Nie udało się usunąć potrawy.");
        setDeleteDialogOpen(false);
        return;
      }

      router.push("/dishes");
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem podczas usuwania potrawy.");
      setDeleteDialogOpen(false);
    } finally {
      setIsDeleting(false);
    }
  }

  if (isEditing) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Powrót do podglądu potrawy
        </Button>
        <DishFormClient
          mode="edit"
          initialDish={dish}
          onCancel={() => setIsEditing(false)}
          onSaved={(updatedDish) => {
            setDish(updatedDish);
            setIsEditing(false);
            setSuccessMessage("Zaktualizowano dane potrawy.");
          }}
        />
      </div>
    );
  }

  const isMissingDetails = dish.ingredients.length === 0 || !dish.instructions;
  const theme = DISH_CATEGORY_THEME[dish.category];
  const CatIcon = theme.icon;
  const instructionParagraphs = dish.instructions
    ? dish.instructions
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/dishes">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Wróć do bazy potraw
          </Button>
        </Link>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={isMissingDetails ? "ai" : "secondary"}
            size="sm"
            disabled={isEnriching}
            onClick={handleAiEnrich}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {isEnriching ? "Generowanie AI..." : "Uzupełnij składniki i przepis"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSuccessMessage(null);
              setIsEditing(true);
            }}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edytuj
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4 text-[var(--destructive)]" aria-hidden="true" />
            Usuń
          </Button>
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

      {/* Hero potrawy */}
      <Card className={cn("overflow-hidden", theme.heroBgClass)}>
        <div className={cn("h-1.5 w-full", theme.topBarClass)} />
        <CardHeader className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                theme.iconWrapClass,
              )}
            >
              <CatIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold",
                theme.badgeClass,
              )}
            >
              {DISH_CATEGORY_LABELS[dish.category]}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground)]">
              <Users className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              {dish.defaultServings} porcji
            </span>
            {dish.prepTimeMinutes ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground)]">
                <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                {dish.prepTimeMinutes} min
              </span>
            ) : null}
            <StarRatingDisplay
              averageScore={dish.ratingSummary.averageScore}
              ratingsCount={dish.ratingSummary.ratingsCount}
              myScore={dish.ratingSummary.myScore}
              className="rounded-full px-2.5 py-0.5"
            />
          </div>

          <CardTitle className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-4xl">
            {dish.name}
          </CardTitle>

          {dish.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {dish.tags.map((tag) => (
                <Badge key={tag} variant="outline">
                  #{tag}
                </Badge>
              ))}
            </div>
          ) : null}

          {safeSourceUrl ? (
            <div>
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] shadow-2xs transition-colors hover:bg-[var(--accent)]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Otwórz zewnętrzny link do przepisu
              </a>
            </div>
          ) : null}
        </CardHeader>
      </Card>

      {/* Oceny Rodziny */}
      <Card>
        <CardContent className="grid gap-5 p-4 sm:p-5 md:grid-cols-12 md:items-start">
          <div className="space-y-2.5 md:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--foreground)]">
                Twoja ocena
              </h2>
              {dish.ratingSummary.averageScore !== null ? (
                <span className="text-xs font-semibold tabular-nums text-amber-800">
                  Średnia: {formatPolishAverageScore(dish.ratingSummary.averageScore)}/5 (
                  {formatRatingsCountLabel(dish.ratingSummary.ratingsCount)})
                </span>
              ) : null}
            </div>
            <StarRatingInput
              value={dish.ratingSummary.myScore}
              onChange={handleSaveRating}
              disabled={isSavingRating}
              size="lg"
            />
            {dish.ratingSummary.myScore !== null ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSavingRating}
                onClick={handleDeleteRating}
                className="h-7 px-2 text-xs text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Usuń moją ocenę
              </Button>
            ) : (
              <p className="text-xs text-[var(--muted-foreground)]">
                Kliknij gwiazdkę, aby zapisać, jak bardzo smakowała Ci ta potrawa.
              </p>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border)]/70 pt-4 md:col-span-7 md:border-t-0 md:border-l md:pt-0 md:pl-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Oceny domowników ({dish.ratingSummary.ratingsCount})
            </h3>
            {!dish.ratings || dish.ratings.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">
                Nikt jeszcze nie ocenił tej potrawy — bądź pierwszy!
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {dish.ratings.map((item) => {
                  const isMe = item.userId === currentUserId;
                  return (
                    <li
                      key={item.userId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 px-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-[var(--accent-foreground)]">
                          {getInitials(item.userName)}
                        </span>
                        <span className="truncate font-medium text-[var(--foreground)]">
                          {item.userName}
                        </span>
                        {isMe ? (
                          <span className="shrink-0 rounded-full bg-[var(--card)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted-foreground)]">
                            Ty
                          </span>
                        ) : null}
                      </div>
                      <StarRatingRow score={item.score} size="sm" />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Składniki + przelicznik porcji + checklista gotowania */}
        <Card className="lg:col-span-5">
          <CardHeader className="space-y-3 border-b border-[var(--border)]/70 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-display text-xl">
                  Składniki ({dish.ingredients.length})
                </CardTitle>
                <CardDescription>
                  Kliknij składnik, aby odhaczyć podczas gotowania.
                </CardDescription>
              </div>
              {checkedIngredientKeys.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setCheckedIngredientKeys([])}
                >
                  Odznacz wszystko
                </Button>
              ) : null}
            </div>

            {dish.ingredients.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
                <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Przelicz na porcje:
                </span>
                <div className="flex items-center gap-2">
                  {displayServings !== dish.defaultServings ? (
                    <button
                      type="button"
                      onClick={() => setDisplayServings(dish.defaultServings)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--accent)]"
                      title={`Przywróć domyślne (${dish.defaultServings})`}
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      {dish.defaultServings}
                    </button>
                  ) : null}
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5">
                    <button
                      type="button"
                      aria-label="Zmniejsz liczbę porcji do przeliczenia"
                      onClick={() =>
                        setDisplayServings((prev) => Math.max(1, prev - 1))
                      }
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="min-w-14 text-center text-xs font-bold tabular-nums text-[var(--foreground)]">
                      {displayServings} porcji
                    </span>
                    <button
                      type="button"
                      aria-label="Zwiększ liczbę porcji do przeliczenia"
                      onClick={() =>
                        setDisplayServings((prev) => Math.min(30, prev + 1))
                      }
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="pt-4">
            {dish.ingredients.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">
                Brak zapisanych składników. Użyj przycisku „Uzupełnij składniki i przepis” lub
                edytuj potrawę.
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {dish.ingredients.map((item, idx) => {
                  const itemKey = item.id ?? `${item.name}-${idx}`;
                  const isChecked = checkedIngredientKeys.includes(itemKey);

                  return (
                    <li key={itemKey}>
                      <button
                        type="button"
                        onClick={() => toggleIngredientChecked(itemKey)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all",
                          isChecked
                            ? "border-[var(--border)]/60 bg-[var(--surface-subtle)]/70 opacity-60"
                            : "border-[var(--border)]/80 bg-[var(--card)] hover:border-stone-300",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                              isChecked
                                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                                : "border-stone-300 bg-white",
                            )}
                          >
                            {isChecked ? <Check className="h-3.5 w-3.5" /> : null}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "font-medium",
                                isChecked
                                  ? "text-[var(--muted-foreground)] line-through"
                                  : "text-[var(--foreground)]",
                              )}
                            >
                              {item.name}
                            </p>
                            <p className="text-[11px] text-[var(--muted-foreground)]">
                              {SHOPPING_CATEGORY_LABELS[item.shoppingCategory]}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 text-xs font-semibold tabular-nums text-[var(--foreground)]">
                          {formatScaledAmount(
                            item.amount,
                            displayServings,
                            dish.defaultServings,
                          )}{" "}
                          {INGREDIENT_UNIT_LABELS[item.unit]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Przepis */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-[var(--border)]/70 pb-4">
            <CardTitle className="font-display text-xl">Sposób przygotowania</CardTitle>
            <CardDescription>
              Czytelny podgląd kroków podczas gotowania w kuchni.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {instructionParagraphs.length > 0 ? (
              <div className="space-y-4">
                {instructionParagraphs.map((paragraph, idx) => (
                  <p
                    key={`step-${idx}`}
                    className="whitespace-pre-line text-[15px] leading-7 text-[var(--foreground)]"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted-foreground)]">
                Brak opisu przygotowania. Możesz go uzupełnić ręcznie w edycji lub wygenerować za
                pomocą AI.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <DishEnrichDialog
        open={enrichDialogOpen}
        onOpenChange={setEnrichDialogOpen}
        dishName={dish.name}
        modelName={enrichModel}
        suggestion={enrichSuggestion}
        hasExistingContent={dish.ingredients.length > 0 || Boolean(dish.instructions)}
        applyLabel="Zastosuj i zapisz"
        isApplying={isApplyingEnrich}
        onApply={handleApplyAndSaveEnrich}
      />

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Usunąć potrawę?"
        description={`Czy na pewno chcesz usunąć „${dish.name}” z książki kucharskiej Rodziny? Usunie to również powiązane wpisy w kalendarzu.`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
            Anuluj
          </Button>
          <Button variant="destructive" disabled={isDeleting} onClick={handleDelete}>
            {isDeleting ? "Usuwanie..." : "Usuń potrawę"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
