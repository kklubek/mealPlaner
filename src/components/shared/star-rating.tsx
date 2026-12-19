"use client";

import * as React from "react";
import { Star } from "lucide-react";
import {
  DISH_RATING_LABELS,
  formatPolishAverageScore,
  type DishRatingScore,
} from "@/lib/dish-ratings";
import { cn } from "@/lib/utils";

interface StarRatingDisplayProps {
  averageScore: number | null;
  ratingsCount: number;
  myScore?: number | null;
  compact?: boolean;
  className?: string;
}

export function StarRatingDisplay({
  averageScore,
  ratingsCount,
  myScore,
  compact = false,
  className,
}: StarRatingDisplayProps) {
  if (averageScore === null || ratingsCount === 0) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-lg border border-amber-200/80 bg-amber-50/90 font-semibold tabular-nums text-amber-900",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs",
        className,
      )}
      title={`Średnia ocena Rodziny: ${formatPolishAverageScore(averageScore)}/5 (${ratingsCount})${myScore ? ` · Twoja ocena: ${myScore}/5` : ""}`}
    >
      <Star
        className={cn(
          "shrink-0 fill-amber-400 text-amber-500",
          compact ? "h-3 w-3" : "h-3.5 w-3.5",
        )}
        aria-hidden="true"
      />
      <span>{formatPolishAverageScore(averageScore)}</span>
      <span className="font-medium text-amber-800/80">({ratingsCount})</span>
    </span>
  );
}

interface StarRatingRowProps {
  score: number;
  size?: "sm" | "md";
  className?: string;
}

export function StarRatingRow({
  score,
  size = "sm",
  className,
}: StarRatingRowProps) {
  const iconClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span
      className={cn("inline-flex items-center gap-0.5", className)}
      aria-label={`Ocena: ${score} na 5 gwiazdek`}
    >
      {[1, 2, 3, 4, 5].map((value) => {
        const filled = value <= score;
        return (
          <Star
            key={value}
            className={cn(
              iconClass,
              filled
                ? "fill-amber-400 text-amber-500"
                : "fill-transparent text-stone-300",
            )}
            aria-hidden="true"
          />
        );
      })}
    </span>
  );
}

interface StarRatingInputProps {
  value: number | null;
  onChange: (score: DishRatingScore) => void;
  disabled?: boolean;
  size?: "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

const SCORES: readonly DishRatingScore[] = [1, 2, 3, 4, 5];

export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  size = "md",
  showLabel = true,
  className,
}: StarRatingInputProps) {
  const [hovered, setHovered] = React.useState<DishRatingScore | null>(null);

  const displayScore = hovered ?? (value && value >= 1 && value <= 5 ? (value as DishRatingScore) : null);
  const buttonClass = size === "lg" ? "h-11 w-11" : "h-9 w-9";
  const iconClass = size === "lg" ? "h-7 w-7" : "h-6 w-6";

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, current: DishRatingScore) {
    if (disabled) {
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = Math.min(5, current + 1) as DishRatingScore;
      onChange(next);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      const prev = Math.max(1, current - 1) as DishRatingScore;
      onChange(prev);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div
        role="radiogroup"
        aria-label="Oceń potrawę od 1 do 5 gwiazdek"
        className="inline-flex items-center gap-0.5"
        onMouseLeave={() => setHovered(null)}
      >
        {SCORES.map((score) => {
          const isActive = displayScore !== null && score <= displayScore;
          const isChecked = value === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={`${score} z 5: ${DISH_RATING_LABELS[score]}`}
              title={`${score}/5 — ${DISH_RATING_LABELS[score]}`}
              disabled={disabled}
              onMouseEnter={() => {
                if (!disabled) {
                  setHovered(score);
                }
              }}
              onFocus={() => {
                if (!disabled) {
                  setHovered(score);
                }
              }}
              onBlur={() => setHovered(null)}
              onKeyDown={(event) => handleKeyDown(event, score)}
              onClick={() => {
                if (!disabled) {
                  onChange(score);
                }
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-xl transition-transform focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none active:scale-90 disabled:cursor-not-allowed disabled:opacity-60",
                buttonClass,
                isActive
                  ? "hover:bg-amber-50"
                  : "hover:bg-[var(--secondary)]",
              )}
            >
              <Star
                className={cn(
                  "transition-colors",
                  iconClass,
                  isActive
                    ? "fill-amber-400 text-amber-500"
                    : "fill-transparent text-stone-300",
                )}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {showLabel ? (
        <span className="min-w-28 text-xs font-medium text-[var(--muted-foreground)]">
          {displayScore ? (
            <span className="font-semibold text-[var(--foreground)]">
              {displayScore}/5 · {DISH_RATING_LABELS[displayScore]}
            </span>
          ) : (
            "Wybierz gwiazdki"
          )}
        </span>
      ) : null}
    </div>
  );
}
