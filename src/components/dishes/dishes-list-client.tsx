"use client";

import * as React from "react";
import Link from "next/link";
import type { DishCategory } from "@prisma/client";
import {
  BookOpen,
  Clock,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { DISH_CATEGORY_LABELS } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import type { DishDto } from "@/components/dishes/types";

interface DishesListClientProps {
  initialDishes: DishDto[];
  availableTags: string[];
}

export function DishesListClient({
  initialDishes,
  availableTags,
}: DishesListClientProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("");
  const [selectedTag, setSelectedTag] = React.useState<string>("");

  const filteredDishes = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return initialDishes.filter((dish) => {
      if (selectedCategory && dish.category !== selectedCategory) {
        return false;
      }
      if (
        selectedTag &&
        !dish.tags.some((tag) => tag.toLowerCase() === selectedTag.toLowerCase())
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
  }, [initialDishes, searchQuery, selectedCategory, selectedTag]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCategory || selectedTag);

  function resetFilters() {
    setSearchQuery("");
    setSelectedCategory("");
    setSelectedTag("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Baza Potraw
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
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

      {/* Wyszukiwanie i filtry */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search
                className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted-foreground)]"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Szukaj po nazwie potrawy, składniku lub tagu..."
                className="pl-9"
                aria-label="Szukaj potraw"
              />
            </div>

            <Select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              aria-label="Filtruj po kategorii"
            >
              <option value="">Wszystkie kategorie</option>
              {(Object.keys(DISH_CATEGORY_LABELS) as DishCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {DISH_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </div>

          {availableTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--muted-foreground)]">
                Tagi:
              </span>
              {availableTags.map((tag) => {
                const isActive = selectedTag.toLowerCase() === tag.toLowerCase();
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(isActive ? "" : tag)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                    }`}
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
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--primary)]">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-[var(--foreground)]">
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
            <p className="text-base font-semibold text-[var(--foreground)]">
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
            return (
              <Link
                key={dish.id}
                href={`/dishes/${dish.id}`}
                className="group block focus-visible:outline-none"
              >
                <Card className="flex h-full flex-col justify-between transition-shadow group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-[var(--ring)]">
                  <CardHeader className="space-y-2 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="secondary">
                        {DISH_CATEGORY_LABELS[dish.category]}
                      </Badge>
                      {needsEnrich ? (
                        <Badge variant="warning" className="gap-1">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Do uzupełnienia
                        </Badge>
                      ) : null}
                    </div>
                    <CardTitle className="line-clamp-2 text-lg group-hover:text-[var(--primary)]">
                      {dish.name}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-0">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {dish.defaultServings} porcji
                      </span>
                      {dish.prepTimeMinutes ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {dish.prepTimeMinutes} min
                        </span>
                      ) : null}
                      <span>Składniki: {dish.ingredients.length}</span>
                    </div>

                    {dish.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {dish.tags.slice(0, 4).map((tag) => (
                          <Badge key={tag} variant="outline" className="text-[11px]">
                            #{tag}
                          </Badge>
                        ))}
                        {dish.tags.length > 4 ? (
                          <span className="text-[11px] text-[var(--muted-foreground)]">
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
