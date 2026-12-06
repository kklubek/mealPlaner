"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type {
  DishCategory,
  IngredientUnit,
  ShoppingCategory,
} from "@prisma/client";
import { Download, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { DishEnrichDialog } from "@/components/dishes/dish-enrich-dialog";
import type {
  DishDto,
  DishEnrichSuggestionDto,
  DishUrlImportResultDto,
  IngredientDto,
} from "@/components/dishes/types";

interface DishFormClientProps {
  mode: "create" | "edit";
  initialDish?: DishDto;
  onCancel?: () => void;
  onSaved?: (dish: DishDto) => void;
}

interface IngredientRowState {
  key: string;
  name: string;
  amount: string;
  unit: IngredientUnit;
  shoppingCategory: ShoppingCategory;
}

function createEmptyIngredientRow(): IngredientRowState {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    amount: "1",
    unit: "SZT",
    shoppingCategory: "OTHER",
  };
}

function toRowState(item: IngredientDto, idx: number): IngredientRowState {
  return {
    key: item.id ?? `row-${idx}-${item.name}`,
    name: item.name,
    amount: String(item.amount),
    unit: item.unit,
    shoppingCategory: item.shoppingCategory,
  };
}

export function DishFormClient({
  mode,
  initialDish,
  onCancel,
  onSaved,
}: DishFormClientProps) {
  const router = useRouter();

  const [name, setName] = React.useState(initialDish?.name ?? "");
  const [category, setCategory] = React.useState<DishCategory>(
    initialDish?.category ?? "MAIN_COURSE",
  );
  const [defaultServings, setDefaultServings] = React.useState(
    String(initialDish?.defaultServings ?? 4),
  );
  const [prepTimeMinutes, setPrepTimeMinutes] = React.useState(
    initialDish?.prepTimeMinutes ? String(initialDish.prepTimeMinutes) : "",
  );
  const [sourceUrl, setSourceUrl] = React.useState(initialDish?.sourceUrl ?? "");
  const [instructions, setInstructions] = React.useState(
    initialDish?.instructions ?? "",
  );
  const [tags, setTags] = React.useState<string[]>(initialDish?.tags ?? []);
  const [tagInput, setTagInput] = React.useState("");
  const [ingredients, setIngredients] = React.useState<IngredientRowState[]>(
    initialDish && initialDish.ingredients.length > 0
      ? initialDish.ingredients.map(toRowState)
      : [],
  );

  const [error, setError] = React.useState<string | null>(null);
  const [importSuccessMessage, setImportSuccessMessage] = React.useState<string | null>(
    null,
  );
  const [isSaving, setIsSaving] = React.useState(false);

  const [isImportingUrl, setIsImportingUrl] = React.useState(false);
  const [importConfirmOpen, setImportConfirmOpen] = React.useState(false);

  const [isEnriching, setIsEnriching] = React.useState(false);
  const [enrichDialogOpen, setEnrichDialogOpen] = React.useState(false);
  const [enrichSuggestion, setEnrichSuggestion] =
    React.useState<DishEnrichSuggestionDto | null>(null);
  const [enrichModel, setEnrichModel] = React.useState<string | null>(null);

  function addTag() {
    const cleaned = tagInput.trim().slice(0, 40);
    if (!cleaned) {
      return;
    }
    const exists = tags.some((t) => t.toLowerCase() === cleaned.toLowerCase());
    if (!exists && tags.length < 20) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((item) => item !== tagToRemove));
  }

  function addIngredientRow() {
    setIngredients((prev) => [...prev, createEmptyIngredientRow()]);
  }

  function updateIngredientRow(
    key: string,
    patch: Partial<IngredientRowState>,
  ) {
    setIngredients((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function removeIngredientRow(key: string) {
    setIngredients((prev) => prev.filter((row) => row.key !== key));
  }

  async function runImportFromUrl(targetUrl: string) {
    setImportConfirmOpen(false);
    setError(null);
    setImportSuccessMessage(null);
    setIsImportingUrl(true);

    try {
      const response = await fetch("/api/ai/dishes/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });

      const rawText = await response.text();
      let data: {
        dish?: DishUrlImportResultDto;
        model?: string;
        error?: string;
      } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as {
            dish?: DishUrlImportResultDto;
            model?: string;
            error?: string;
          };
        } catch {
          data = {};
        }
      }

      if (!response.ok || !data.dish) {
        setError(data.error ?? "Nie udało się pobrać przepisu z podanego linku.");
        return;
      }

      setName(data.dish.name);
      setCategory(data.dish.category);
      setDefaultServings(String(data.dish.defaultServings));
      setPrepTimeMinutes(
        data.dish.prepTimeMinutes ? String(data.dish.prepTimeMinutes) : "",
      );
      setSourceUrl(data.dish.sourceUrl);
      setInstructions(data.dish.instructions);
      setTags(data.dish.tags);
      setIngredients(data.dish.ingredients.map(toRowState));
      setImportSuccessMessage(
        `Pobrano przepis ze strony i wypełniono formularz (${data.dish.ingredients.length} składników). Sprawdź pola przed zapisaniem.`,
      );
    } catch {
      setError("Błąd połączenia z serwerem podczas pobierania przepisu z linku.");
    } finally {
      setIsImportingUrl(false);
    }
  }

  function handleImportUrlClick() {
    setError(null);
    setImportSuccessMessage(null);

    const trimmedUrl = sourceUrl.trim();
    if (!trimmedUrl) {
      setError("Wklej najpierw link do strony z przepisem.");
      return;
    }
    if (!isSafeHttpUrl(trimmedUrl)) {
      setError("Link zewnętrzny musi zaczynać się od http:// lub https://.");
      return;
    }

    const hasExistingFormData = Boolean(
      name.trim() ||
        instructions.trim() ||
        prepTimeMinutes.trim() ||
        tags.length > 0 ||
        ingredients.some((row) => row.name.trim()),
    );

    if (hasExistingFormData) {
      setImportConfirmOpen(true);
      return;
    }

    void runImportFromUrl(trimmedUrl);
  }

  async function handleAiEnrich() {
    setError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Wpisz najpierw nazwę potrawy (co najmniej 2 znaki), aby użyć AI.");
      return;
    }

    const parsedServings = Number.parseInt(defaultServings, 10);
    const servingsValue =
      Number.isFinite(parsedServings) && parsedServings >= 1 && parsedServings <= 30
        ? parsedServings
        : 4;

    setIsEnriching(true);
    try {
      const response = await fetch("/api/ai/dishes/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          category,
          defaultServings: servingsValue,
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

  function applyEnrichSuggestion(suggestion: DishEnrichSuggestionDto) {
    setPrepTimeMinutes(String(suggestion.prepTimeMinutes));
    setDefaultServings(String(suggestion.defaultServings));
    setInstructions(suggestion.instructions);
    setIngredients(suggestion.ingredients.map(toRowState));

    const mergedTags = [...tags];
    for (const newTag of suggestion.tags) {
      if (
        !mergedTags.some((existing) => existing.toLowerCase() === newTag.toLowerCase()) &&
        mergedTags.length < 20
      ) {
        mergedTags.push(newTag);
      }
    }
    setTags(mergedTags);
    setEnrichDialogOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedUrl = sourceUrl.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      setError("Link zewnętrzny musi zaczynać się od http:// lub https://.");
      return;
    }

    const parsedServings = Number.parseInt(defaultServings, 10);
    if (!Number.isFinite(parsedServings) || parsedServings < 1 || parsedServings > 30) {
      setError("Domyślna liczba porcji musi być liczbą całkowitą od 1 do 30.");
      return;
    }

    let parsedPrepTime: number | null = null;
    if (prepTimeMinutes.trim()) {
      const value = Number.parseInt(prepTimeMinutes, 10);
      if (!Number.isFinite(value) || value < 1 || value > 600) {
        setError("Czas przygotowania musi wynosić od 1 do 600 minut.");
        return;
      }
      parsedPrepTime = value;
    }

    const preparedIngredients: IngredientDto[] = [];
    for (const row of ingredients) {
      const trimmedIngName = row.name.trim();
      if (!trimmedIngName) {
        continue;
      }
      const parsedAmount = Number.parseFloat(row.amount.replace(",", "."));
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        setError(`Podaj prawidłową ilość (> 0) dla składnika „${trimmedIngName}”.`);
        return;
      }
      preparedIngredients.push({
        name: trimmedIngName,
        amount: parsedAmount,
        unit: row.unit,
        shoppingCategory: row.shoppingCategory,
      });
    }

    setIsSaving(true);
    try {
      const url =
        mode === "create"
          ? "/api/dishes"
          : `/api/dishes/${encodeURIComponent(initialDish?.id ?? "")}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          defaultServings: parsedServings,
          prepTimeMinutes: parsedPrepTime,
          instructions: instructions.trim() || null,
          sourceUrl: trimmedUrl || null,
          tags,
          ingredients: preparedIngredients,
        }),
      });

      const data = (await response.json()) as { dish?: DishDto; error?: string };
      if (!response.ok || !data.dish) {
        setError(data.error ?? "Nie udało się zapisać potrawy.");
        return;
      }

      if (onSaved) {
        onSaved(data.dish);
      } else {
        router.push(`/dishes/${data.dish.id}`);
      }
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem podczas zapisu potrawy.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {importSuccessMessage ? (
          <Alert variant="success">
            <AlertDescription>{importSuccessMessage}</AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="font-display text-2xl font-bold">
                {mode === "create" ? "Nowa potrawa" : `Edycja: ${initialDish?.name ?? ""}`}
              </CardTitle>
              <CardDescription>
                Wklej link do przepisu, aby automatycznie wypełnić pola, podaj dane ręcznie lub
                użyj asystenta AI.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ai"
              disabled={isEnriching || isImportingUrl || name.trim().length < 2}
              onClick={handleAiEnrich}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {isEnriching ? "Generowanie AI..." : "Uzupełnij składniki i przepis"}
            </Button>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3.5 space-y-1.5">
              <Label htmlFor="dish-source-url">Link do źródła przepisu (opcjonalnie)</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="dish-source-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="https://..."
                  className="sm:flex-1"
                />
                <Button
                  type="button"
                  variant="ai"
                  disabled={isImportingUrl || isEnriching || isSaving || !sourceUrl.trim()}
                  onClick={handleImportUrlClick}
                  className="shrink-0"
                >
                  {isImportingUrl ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isImportingUrl ? "Pobieranie przepisu..." : "Pobierz przepis z linku"}
                </Button>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Wklej link do strony z przepisem i kliknij przycisk, aby automatycznie pobrać i
                wypełnić pola formularza.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dish-name">Nazwa potrawy *</Label>
                <Input
                  id="dish-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Np. Zupa pomidorowa z ryżem"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dish-category">Kategoria *</Label>
                <Select
                  id="dish-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as DishCategory)}
                >
                  {(Object.keys(DISH_CATEGORY_LABELS) as DishCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {DISH_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dish-servings">Domyślne porcje</Label>
                  <Input
                    id="dish-servings"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={defaultServings}
                    onChange={(event) => setDefaultServings(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-prep-time">Czas (min)</Label>
                  <Input
                    id="dish-prep-time"
                    type="number"
                    min={1}
                    max={600}
                    value={prepTimeMinutes}
                    onChange={(event) => setPrepTimeMinutes(event.target.value)}
                    placeholder="Np. 35"
                  />
                </div>
              </div>
            </div>

            {/* Tagi */}
            <div className="space-y-2">
              <Label htmlFor="dish-tag-input">Tagi</Label>
              <div className="flex gap-2">
                <Input
                  id="dish-tag-input"
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Np. szybkie, dla dzieci, na 2 dni..."
                  maxLength={40}
                />
                <Button type="button" variant="outline" onClick={addTag}>
                  Dodaj tag
                </Button>
              </div>
              {tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1 pr-1.5">
                      <span>#{tag}</span>
                      <button
                        type="button"
                        aria-label={`Usuń tag ${tag}`}
                        onClick={() => removeTag(tag)}
                        className="cursor-pointer rounded-full p-0.5 hover:bg-black/10"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Składniki */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Składniki ({ingredients.length})</CardTitle>
              <CardDescription>
                Ustrukturyzowane składniki pozwalają automatycznie tworzyć listę zakupów.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addIngredientRow}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Dodaj składnik
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {ingredients.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-sm text-[var(--muted-foreground)]">
                Brak dodanych składników. Kliknij „Dodaj składnik” lub użyj przycisku „Uzupełnij
                składniki i przepis”.
              </p>
            ) : (
              ingredients.map((row, index) => (
                <div
                  key={row.key}
                  className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-5">
                    <Input
                      aria-label={`Nazwa składnika ${index + 1}`}
                      value={row.name}
                      onChange={(event) =>
                        updateIngredientRow(row.key, { name: event.target.value })
                      }
                      placeholder="Nazwa składnika"
                      maxLength={120}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-3">
                    <Input
                      aria-label={`Ilość składnika ${index + 1}`}
                      type="number"
                      step="any"
                      min="0.01"
                      value={row.amount}
                      onChange={(event) =>
                        updateIngredientRow(row.key, { amount: event.target.value })
                      }
                      placeholder="Ilość"
                    />
                    <Select
                      aria-label={`Jednostka składnika ${index + 1}`}
                      value={row.unit}
                      onChange={(event) =>
                        updateIngredientRow(row.key, {
                          unit: event.target.value as IngredientUnit,
                        })
                      }
                    >
                      {(Object.keys(INGREDIENT_UNIT_LABELS) as IngredientUnit[]).map((unit) => (
                        <option key={unit} value={unit}>
                          {INGREDIENT_UNIT_LABELS[unit]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 sm:col-span-4">
                    <Select
                      aria-label={`Dział zakupowy składnika ${index + 1}`}
                      value={row.shoppingCategory}
                      onChange={(event) =>
                        updateIngredientRow(row.key, {
                          shoppingCategory: event.target.value as ShoppingCategory,
                        })
                      }
                    >
                      {(Object.keys(SHOPPING_CATEGORY_LABELS) as ShoppingCategory[]).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {SHOPPING_CATEGORY_LABELS[cat]}
                          </option>
                        ),
                      )}
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Usuń składnik"
                      onClick={() => removeIngredientRow(row.key)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--destructive)]" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Przepis */}
        <Card>
          <CardHeader>
            <CardTitle>Przepis / instrukcja przygotowania</CardTitle>
            <CardDescription>Opcjonalny opis krok po kroku (czysty tekst / Markdown).</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              aria-label="Przepis"
              rows={8}
              maxLength={20000}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="Opisz kolejne kroki przygotowania potrawy..."
            />
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (onCancel) {
                onCancel();
              } else {
                router.push("/dishes");
              }
            }}
          >
            Anuluj
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving
              ? "Zapisywanie..."
              : mode === "create"
                ? "Zapisz potrawę"
                : "Zapisz zmiany"}
          </Button>
        </div>
      </form>

      <DishEnrichDialog
        open={enrichDialogOpen}
        onOpenChange={setEnrichDialogOpen}
        dishName={name.trim() || "Nowa potrawa"}
        modelName={enrichModel}
        suggestion={enrichSuggestion}
        hasExistingContent={ingredients.length > 0 || instructions.trim().length > 0}
        applyLabel="Zastosuj do formularza"
        onApply={applyEnrichSuggestion}
      />

      <Dialog
        open={importConfirmOpen}
        onOpenChange={setImportConfirmOpen}
        title="Nadpisać obecne pola formularza?"
        description="Formularz zawiera już wpisane dane. Pobranie przepisu ze strony zastąpi nazwę, kategorię, porcje, czas, tagi, składniki oraz instrukcję przygotowania."
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={isImportingUrl}
            onClick={() => setImportConfirmOpen(false)}
          >
            Anuluj
          </Button>
          <Button
            type="button"
            variant="ai"
            disabled={isImportingUrl}
            onClick={() => void runImportFromUrl(sourceUrl.trim())}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Pobierz i wypełnij
          </Button>
        </div>
      </Dialog>
    </>
  );
}
