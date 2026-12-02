"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Pencil,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  DISH_CATEGORY_LABELS,
  INGREDIENT_UNIT_LABELS,
  SHOPPING_CATEGORY_LABELS,
} from "@/lib/labels";
import { isSafeHttpUrl } from "@/lib/url";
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
import type {
  DishDto,
  DishEnrichSuggestionDto,
} from "@/components/dishes/types";

interface DishDetailClientProps {
  initialDish: DishDto;
}

export function DishDetailClient({ initialDish }: DishDetailClientProps) {
  const router = useRouter();
  const [dish, setDish] = React.useState<DishDto>(initialDish);
  const [isEditing, setIsEditing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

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
            variant={isMissingDetails ? "default" : "secondary"}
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

      {/* Nagłówek potrawy */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{DISH_CATEGORY_LABELS[dish.category]}</Badge>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-0.5 text-xs text-[var(--foreground)]">
              <Users className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              {dish.defaultServings} porcji
            </span>
            {dish.prepTimeMinutes ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-0.5 text-xs text-[var(--foreground)]">
                <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                {dish.prepTimeMinutes} min
              </span>
            ) : null}
          </div>
          <CardTitle className="text-2xl sm:text-3xl">{dish.name}</CardTitle>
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
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--primary)] hover:underline"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Otwórz zewnętrzny link do przepisu
              </a>
            </div>
          ) : null}
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Składniki */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Składniki ({dish.ingredients.length})</CardTitle>
            <CardDescription>Dla {dish.defaultServings} porcji</CardDescription>
          </CardHeader>
          <CardContent>
            {dish.ingredients.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">
                Brak zapisanych składników. Użyj przycisku „Uzupełnij składniki i przepis” lub
                edytuj potrawę.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {dish.ingredients.map((item, idx) => (
                  <li
                    key={item.id ?? `${item.name}-${idx}`}
                    className="flex items-start justify-between gap-2 border-b border-[var(--border)]/60 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-[var(--foreground)]">{item.name}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {SHOPPING_CATEGORY_LABELS[item.shoppingCategory]}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium text-[var(--foreground)]">
                      {item.amount} {INGREDIENT_UNIT_LABELS[item.unit]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Przepis */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sposób przygotowania</CardTitle>
          </CardHeader>
          <CardContent>
            {dish.instructions ? (
              <div className="whitespace-pre-line text-sm leading-relaxed text-[var(--foreground)]">
                {dish.instructions}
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
