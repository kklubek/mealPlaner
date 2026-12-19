"use client";

import * as React from "react";
import Link from "next/link";
import type { DishCategory } from "@prisma/client";
import {
  BookOpen,
  Clock,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { DISH_CATEGORY_LABELS } from "@/lib/labels";
import {
  sortDishesWithRatings,
  type DishRatingFilterOption,
  type DishRatingSortOption,
} from "@/lib/dish-ratings";
import { DISH_CATEGORY_THEME } from "@/lib/ui-theme";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { StarRatingDisplay } from "@/components/shared/star-rating";
import type { DishDto } from "@/components/dishes/types";

interface DishesListClientProps {
  initialDishes: DishDto[];
  availableTags: string[];
}

const DISH_CATEGORIES = Object.keys(DISH_CATEGORY_LABELS) as DishCategory[];

export function DishesListClient({
  initialDishes,
  availableTags,
}: DishesListClientProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("");
  const [selectedTag, setSelectedTag] = React.useState<string>("");
  const [ratingFilter, setRatingFilter] =
    React.useState<DishRatingFilterOption>("all");
  const [sortOption, setSortOption] =
    React.useState<DishRatingSortOption>("updated");

  const filteredDishes = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = initialDishes.filter((dish) => {
      if (selectedCategory && dish.category !== selectedCategory) {
        return false;
      }
      if (
        selectedTag &&
        !dish.tags.some((tag) => tag.toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false;
      }
      if (
        ratingFilter === "favorites" &&
        (dish.ratingSummary.averageScore === null ||
          dish.ratingSummary.averageScore < 4)
      ) {
        return false;
      }
      if (
        ratingFilter === "unrated_by_me" &&
        dish.ratingSummary.myScore !== null
      ) {
        return false;
      }
      if (!query) {
        return true;
      }
      const matchesName = dish.name.toLowerCase().includes(query);
      const matchesIngredient = dish.ingredients.some((item) =>
        item.name.toLowerCase().includes(query),
      );
      const matchesTag = dish.tags.some((tag) => tag.toLowerCase().includes(query));
      return matchesName || matchesIngredient || matchesTag;
    });

    return sortDishesWithRatings(matched, sortOption);
  }, [
    initialDishes,
    searchQuery,
    selectedCategory,
    selectedTag,
    ratingFilter,
    sortOption,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedCategory ||
      selectedTag ||
      ratingFilter !== "all" ||
      sortOption !== "updated",
  );

  function resetFilters() {
    setSearchQuery("");
    setSelectedCategory("");
    setSelectedTag("");
    setRatingFilter("all");
    setSortOption("updated");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Baza Potraw
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Wspólna książka kucharska Waszej Rodziny ({initialDishes.length}{" "}
            {initialDishes.length === 1
              ? "potrawa"
              : initialDishes.length >= 2 && initialDishes.length <= 4
                ? "potrawy"
                : "potraw"}
            ).
          </p>
        </div>

        <Link href="/dishes/new">
          <Button className="w-full sm:w-auto">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Dodaj potrawę
          </Button>
        </Link>
      </div>

      {/* Wyszukiwanie i pigułki filtrów */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[var(--muted-foreground)]"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Szukaj po nazwie potrawy, składniku lub tagu..."
              className="pr-10 pl-10"
              aria-label="Szukaj potraw"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Wyczyść wyszukiwanie"
                onClick={() => setSearchQuery("")}
                className="absolute top-2.5 right-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Poziomo przewijane pigułki kategorii (przyjazne kciukowi na mobile) */}
          <div
            role="group"
            aria-label="Filtruj po kategorii"
            className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5"
          >
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95",
                selectedCategory === ""
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-2xs"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Wszystkie
            </button>

            {DISH_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              const theme = DISH_CATEGORY_THEME[cat];
              const CatIcon = theme.icon;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(isSelected ? "" : cat)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95",
                    isSelected
                      ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)] shadow-2xs"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
                  )}
                >
                  <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {DISH_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {/* Pigułki ocen i sortowanie */}
          <div className="flex flex-col gap-3 border-t border-[var(--border)]/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filtruj po ocenie"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { value: "all", label: "Wszystkie" },
                  { value: "favorites", label: "Ulubione (4+ ★)" },
                  { value: "unrated_by_me", label: "Bez mojej oceny" },
                ] as const
              ).map((option) => {
                const isActive = ratingFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setRatingFilter(option.value)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                      isActive
                        ? "border-amber-400 bg-amber-50 text-amber-900"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {option.value === "favorites" ? (
                      <Star
                        className="h-3 w-3 fill-amber-400 text-amber-500"
                        aria-hidden="true"
                      />
                    ) : null}
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="dishes-sort-select"
                className="shrink-0 text-xs font-medium text-[var(--muted-foreground)]"
              >
                Sortuj:
              </label>
              <Select
                id="dishes-sort-select"
                value={sortOption}
                onChange={(event) =>
                  setSortOption(event.target.value as DishRatingSortOption)
                }
                className="h-9 min-w-44 text-xs"
              >
                <option value="updated">Ostatnio zmienione</option>
                <option value="rating_desc">Najwyżej oceniane</option>
                <option value="rating_asc">Najniżej oceniane</option>
                <option value="name">Alfabetycznie (A–Z)</option>
              </Select>
            </div>
          </div>

          {availableTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)]/70 pt-3">
              <span className="mr-1 text-xs font-medium text-[var(--muted-foreground)]">
                Tagi:
              </span>
              {availableTags.map((tag) => {
                const isActive = selectedTag.toLowerCase() === tag.toLowerCase();
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(isActive ? "" : tag)}
                    className={cn(
                      "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      isActive
                        ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                        : "border-[var(--border)] bg-[var(--surface-subtle)]/70 text-[var(--muted-foreground)] hover:bg-[var(--secondary)]",
                    )}
                  >
                    #{tag}
                  </button>
                );
              })}
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-7 px-2 text-xs"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Wyczyść filtry
                </Button>
              ) : null}
            </div>
          ) : hasActiveFilters ? (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-7 px-2 text-xs"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Wyczyść filtry
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Lista kart */}
      {initialDishes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--primary)] ring-1 ring-emerald-200/70">
              <BookOpen className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-xl font-bold text-[var(--foreground)]">
                Książka kucharska jest jeszcze pusta
              </p>
              <p className="max-w-md text-sm text-[var(--muted-foreground)]">
                Dodaj pierwszą domową potrawę — możesz wpisać tylko jej nazwę, a AI pomoże
                uzupełnić składniki i przepis.
              </p>
            </div>
            <Link href="/dishes/new">
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Dodaj pierwszą potrawę
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : filteredDishes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p className="font-display text-lg font-bold text-[var(--foreground)]">
              Brak potraw pasujących do wybranych filtrów
            </p>
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Pokaż wszystkie potrawy
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDishes.map((dish) => {
            const needsEnrich =
              dish.ingredients.length === 0 || !dish.instructions;
            const theme = DISH_CATEGORY_THEME[dish.category];
            const CatIcon = theme.icon;

            return (
              <Link
                key={dish.id}
                href={`/dishes/${dish.id}`}
                className="group block focus-visible:outline-none"
              >
                <Card className="flex h-full flex-col justify-between overflow-hidden transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-stone-300 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-[var(--ring)]">
                  <div>
                    <div className={cn("h-1.5 w-full", theme.topBarClass)} />
                    <CardHeader className="space-y-2.5 pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                              theme.iconWrapClass,
                            )}
                          >
                            <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                              theme.badgeClass,
                            )}
                          >
                            {DISH_CATEGORY_LABELS[dish.category]}
                          </span>
                        </div>
                        {needsEnrich ? (
                          <Badge variant="warning" className="gap-1">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            Do uzupełnienia
                          </Badge>
                        ) : null}
                      </div>
                      <CardTitle className="font-display line-clamp-2 text-xl font-bold leading-snug group-hover:text-[var(--primary)]">
                        {dish.name}
                      </CardTitle>
                    </CardHeader>
                  </div>

                  <CardContent className="space-y-3 pt-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 font-medium tabular-nums text-[var(--foreground)]">
                        <Users className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                        {dish.defaultServings} porcji
                      </span>
                      {dish.prepTimeMinutes ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 font-medium tabular-nums text-[var(--foreground)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                          {dish.prepTimeMinutes} min
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 font-medium tabular-nums text-[var(--foreground)]">
                        <Utensils className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                        {dish.ingredients.length} skł.
                      </span>
                      <StarRatingDisplay
                        averageScore={dish.ratingSummary.averageScore}
                        ratingsCount={dish.ratingSummary.ratingsCount}
                        myScore={dish.ratingSummary.myScore}
                      />
                      {dish.ratingSummary.myScore !== null ? (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium tabular-nums text-[var(--muted-foreground)]"
                          title={`Twoja ocena: ${dish.ratingSummary.myScore}/5`}
                        >
                          Ty: {dish.ratingSummary.myScore}★
                        </span>
                      ) : null}
                    </div>

                    {dish.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {dish.tags.slice(0, 4).map((tag) => (
                          <Badge key={tag} variant="outline" className="text-[11px]">
                            #{tag}
                          </Badge>
                        ))}
                        {dish.tags.length > 4 ? (
                          <span className="self-center text-[11px] font-medium text-[var(--muted-foreground)]">
                            +{dish.tags.length - 4}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
