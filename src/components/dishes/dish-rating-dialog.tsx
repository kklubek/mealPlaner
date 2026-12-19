"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import {
  formatPolishAverageScore,
  formatRatingsCountLabel,
  type DishRatingItemDto,
  type DishRatingScore,
  type DishRatingSummary,
} from "@/lib/dish-ratings";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  StarRatingInput,
  StarRatingRow,
} from "@/components/shared/star-rating";

interface DishRatingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dishId: string | null;
  dishName: string;
  initialSummary: DishRatingSummary;
  currentUserId: string;
  onRated: (dishId: string, summary: DishRatingSummary) => void;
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

export function DishRatingDialog({
  open,
  onOpenChange,
  dishId,
  dishName,
  initialSummary,
  currentUserId,
  onRated,
}: DishRatingDialogProps) {
  const [summary, setSummary] = React.useState<DishRatingSummary>(initialSummary);
  const [ratings, setRatings] = React.useState<DishRatingItemDto[]>([]);
  const [isLoadingDetails, setIsLoadingDetails] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !dishId) {
      return;
    }
    setSummary(initialSummary);
    setRatings([]);
    setError(null);

    let cancelled = false;
    setIsLoadingDetails(true);
    fetch(`/api/dishes/${encodeURIComponent(dishId)}`)
      .then(async (response) => {
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as {
          dish?: {
            ratingSummary?: DishRatingSummary;
            ratings?: DishRatingItemDto[];
          };
        };
        if (cancelled || !data.dish) {
          return;
        }
        if (data.dish.ratingSummary) {
          setSummary(data.dish.ratingSummary);
        }
        if (Array.isArray(data.dish.ratings)) {
          setRatings(data.dish.ratings);
        }
      })
      .catch(() => {
        // Keep initialSummary if background fetch fails
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingDetails(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, dishId, initialSummary]);

  async function handleSaveScore(score: DishRatingScore) {
    if (!dishId) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/dishes/${encodeURIComponent(dishId)}/rating`,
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

      setSummary(data.ratingSummary);
      if (Array.isArray(data.ratings)) {
        setRatings(data.ratings);
      }
      onRated(dishId, data.ratingSummary);
    } catch {
      setError("Błąd połączenia z serwerem podczas zapisywania oceny.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteScore() {
    if (!dishId) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/dishes/${encodeURIComponent(dishId)}/rating`,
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
        setError(data?.error ?? "Nie udało się usunąć oceny.");
        return;
      }

      setSummary(data.ratingSummary);
      if (Array.isArray(data.ratings)) {
        setRatings(data.ratings);
      }
      onRated(dishId, data.ratingSummary);
    } catch {
      setError("Błąd połączenia z serwerem podczas usuwania oceny.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Oceń potrawę"
      description={dishName}
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Twoja ocena
            </p>
            {summary.averageScore !== null ? (
              <span className="text-xs font-semibold tabular-nums text-amber-800">
                Średnia: {formatPolishAverageScore(summary.averageScore)}/5 (
                {formatRatingsCountLabel(summary.ratingsCount)})
              </span>
            ) : (
              <span className="text-xs text-[var(--muted-foreground)]">
                Brak ocen
              </span>
            )}
          </div>

          <StarRatingInput
            value={summary.myScore}
            onChange={handleSaveScore}
            disabled={isSaving}
            size="lg"
          />

          {summary.myScore !== null ? (
            <div className="pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={handleDeleteScore}
                className="h-8 px-2 text-xs text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Usuń moją ocenę
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            Oceny domowników
          </p>
          {isLoadingDetails ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              Ładowanie ocen...
            </p>
          ) : ratings.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              Nikt jeszcze nie ocenił tej potrawy — bądź pierwszy!
            </p>
          ) : (
            <ul className="space-y-1.5">
              {ratings.map((item) => {
                const isMe = item.userId === currentUserId;
                return (
                  <li
                    key={item.userId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-[var(--accent-foreground)]">
                        {getInitials(item.userName)}
                      </span>
                      <span className="truncate font-medium text-[var(--foreground)]">
                        {item.userName}
                      </span>
                      {isMe ? (
                        <span className="rounded-full bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted-foreground)]">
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

        <div className="flex justify-end pt-1">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Gotowe
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
