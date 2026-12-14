"use client";

import * as React from "react";
import {
  COMMON_MEAT_TYPES,
  MEAT_TYPE_LABELS,
  normalizeAllowedMeatTypes,
  type MeatType,
} from "@/lib/ai/meal-plan-protein";
import { MEAT_TYPE_OPTIONS } from "@/lib/labels";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface MeatTypesSelectorProps {
  value: readonly MeatType[];
  onChange: (next: MeatType[]) => void;
  disabled?: boolean;
  label?: string;
  disabledReason?: string;
  compact?: boolean;
}

/**
 * Reusable multi-select pill control for restricting allowed meat species.
 * An empty array [] represents "Dowolne" (no species restriction).
 */
export function MeatTypesSelector({
  value,
  onChange,
  disabled = false,
  label = "Dozwolone rodzaje mięsa",
  disabledReason,
  compact = false,
}: MeatTypesSelectorProps) {
  const normalized = React.useMemo(
    () => normalizeAllowedMeatTypes(value),
    [value],
  );

  const isAny = normalized.length === 0;
  const isCommonPresetActive =
    normalized.length === COMMON_MEAT_TYPES.length &&
    COMMON_MEAT_TYPES.every((mt) => normalized.includes(mt));

  function handleToggle(meatType: MeatType) {
    const next = normalized.includes(meatType)
      ? normalized.filter((item) => item !== meatType)
      : [...normalized, meatType];
    onChange(normalizeAllowedMeatTypes(next));
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className={compact ? "text-[11px]" : "text-xs sm:text-sm"}>
          {label}
        </Label>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...COMMON_MEAT_TYPES])}
          className={cn(
            "cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55",
            isCommonPresetActive
              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
              : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
          )}
        >
          Podstawowe
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([])}
          className={cn(
            "cursor-pointer rounded-full border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55",
            compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs",
            isAny
              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
              : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
          )}
        >
          Dowolne
        </button>
        {MEAT_TYPE_OPTIONS.map((option) => {
          const active = normalized.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              onClick={() => handleToggle(option.value)}
              className={cn(
                "cursor-pointer rounded-full border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55",
                compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs",
                active
                  ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--muted-foreground)]">
        {disabled && disabledReason
          ? disabledReason
          : normalized.length > 0
            ? `Wyłącznie: ${normalized.map((mt) => MEAT_TYPE_LABELS[mt]).join(", ")} (pozostałe mięsa wykluczone).`
            : "Wszystkie rodzaje mięsa dozwolone (kliknij wybrane, aby zawęzić)."}
      </p>
    </div>
  );
}
