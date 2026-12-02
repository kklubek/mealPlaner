"use client";

import * as React from "react";
import { Clock, Sparkles, Users } from "lucide-react";
import {
  INGREDIENT_UNIT_LABELS,
  SHOPPING_CATEGORY_LABELS,
} from "@/lib/labels";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { DishEnrichSuggestionDto } from "@/components/dishes/types";

interface DishEnrichDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dishName: string;
  modelName: string | null;
  suggestion: DishEnrichSuggestionDto | null;
  hasExistingContent: boolean;
  applyLabel: string;
  isApplying?: boolean;
  onApply: (suggestion: DishEnrichSuggestionDto) => void;
}

export function DishEnrichDialog({
  open,
  onOpenChange,
  dishName,
  modelName,
  suggestion,
  hasExistingContent,
  applyLabel,
  isApplying = false,
  onApply,
}: DishEnrichDialogProps) {
  if (!suggestion) {
    return null;
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Propozycja AI dla: ${dishName}`}
      description={
        modelName
          ? `Wygenerowano modelem ${modelName}. Przejrzyj składniki i przepis przed zapisem.`
          : "Przejrzyj wygenerowane składniki i przepis przed zapisem."
      }
      className="sm:max-w-2xl"
    >
      <div className="space-y-4">
        {hasExistingContent ? (
          <Alert variant="warning">
            <AlertDescription>
              Zastosowanie propozycji AI zastąpi obecne składniki oraz treść przepisu.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary)] px-3 py-1 font-medium text-[var(--foreground)]">
            <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            {suggestion.prepTimeMinutes} min
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary)] px-3 py-1 font-medium text-[var(--foreground)]">
            <Users className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            {suggestion.defaultServings} porcje
          </span>
          {suggestion.tags.map((tag) => (
            <Badge key={tag} variant="outline">
              #{tag}
            </Badge>
          ))}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            Proponowane składniki ({suggestion.ingredients.length})
          </h3>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3">
            <ul className="space-y-1.5 text-sm">
              {suggestion.ingredients.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-2 border-b border-[var(--border)]/60 pb-1 last:border-b-0 last:pb-0"
                >
                  <span className="font-medium text-[var(--foreground)]">{item.name}</span>
                  <span className="shrink-0 text-xs text-[var(--muted-foreground)]">
                    {item.amount} {INGREDIENT_UNIT_LABELS[item.unit]} •{" "}
                    {SHOPPING_CATEGORY_LABELS[item.shoppingCategory]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">Przepis</h3>
          <div className="max-h-56 overflow-y-auto whitespace-pre-line rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3 text-sm leading-relaxed text-[var(--foreground)]">
            {suggestion.instructions}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={isApplying}
            onClick={() => onOpenChange(false)}
          >
            Anuluj
          </Button>
          <Button
            type="button"
            disabled={isApplying}
            onClick={() => onApply(suggestion)}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {isApplying ? "Zapisywanie..." : applyLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
