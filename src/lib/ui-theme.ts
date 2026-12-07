import type {
  DishCategory,
  MealSlot,
  ShoppingCategory,
} from "@prisma/client";
import type { ProteinType } from "@/lib/ai/meal-plan-protein";
import {
  Beef,
  Carrot,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  Flame,
  Milk,
  Moon,
  Package,
  Soup,
  Sunrise,
  Utensils,
  Wheat,
  type LucideIcon,
} from "lucide-react";

export interface MealSlotThemeItem {
  shortLabel: string;
  icon: LucideIcon;
  barClass: string;
  badgeClass: string;
  dotClass: string;
  softBgClass: string;
}

export const MEAL_SLOT_THEME: Record<MealSlot, MealSlotThemeItem> = {
  BREAKFAST: {
    shortLabel: "Śniadanie",
    icon: Sunrise,
    barClass: "bg-amber-500",
    badgeClass: "border-amber-200/80 bg-amber-50 text-amber-800",
    dotClass: "bg-amber-500",
    softBgClass: "bg-amber-50/70",
  },
  SOUP: {
    shortLabel: "Zupa",
    icon: Soup,
    barClass: "bg-orange-500",
    badgeClass: "border-orange-200/80 bg-orange-50 text-orange-800",
    dotClass: "bg-orange-500",
    softBgClass: "bg-orange-50/70",
  },
  MAIN: {
    shortLabel: "Obiad",
    icon: Utensils,
    barClass: "bg-emerald-600",
    badgeClass: "border-emerald-200/80 bg-emerald-50 text-emerald-800",
    dotClass: "bg-emerald-600",
    softBgClass: "bg-emerald-50/70",
  },
  DINNER: {
    shortLabel: "Kolacja",
    icon: Moon,
    barClass: "bg-indigo-500",
    badgeClass: "border-indigo-200/80 bg-indigo-50 text-indigo-800",
    dotClass: "bg-indigo-500",
    softBgClass: "bg-indigo-50/70",
  },
  SNACK: {
    shortLabel: "Przekąska",
    icon: Cookie,
    barClass: "bg-rose-500",
    badgeClass: "border-rose-200/80 bg-rose-50 text-rose-800",
    dotClass: "bg-rose-500",
    softBgClass: "bg-rose-50/70",
  },
};

export interface DishCategoryThemeItem {
  icon: LucideIcon;
  topBarClass: string;
  iconWrapClass: string;
  badgeClass: string;
  heroBgClass: string;
}

export const DISH_CATEGORY_THEME: Record<DishCategory, DishCategoryThemeItem> = {
  BREAKFAST: {
    icon: Coffee,
    topBarClass: "bg-gradient-to-r from-amber-400 to-orange-400",
    iconWrapClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
    badgeClass: "border-amber-200/80 bg-amber-50 text-amber-800",
    heroBgClass: "bg-gradient-to-br from-amber-50/80 via-white to-white",
  },
  SOUP: {
    icon: Soup,
    topBarClass: "bg-gradient-to-r from-orange-400 to-amber-500",
    iconWrapClass: "bg-orange-50 text-orange-700 ring-1 ring-orange-200/70",
    badgeClass: "border-orange-200/80 bg-orange-50 text-orange-800",
    heroBgClass: "bg-gradient-to-br from-orange-50/80 via-white to-white",
  },
  MAIN_COURSE: {
    icon: Utensils,
    topBarClass: "bg-gradient-to-r from-emerald-500 to-green-600",
    iconWrapClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
    badgeClass: "border-emerald-200/80 bg-emerald-50 text-emerald-800",
    heroBgClass: "bg-gradient-to-br from-emerald-50/80 via-white to-white",
  },
  ONE_POT: {
    icon: CookingPot,
    topBarClass: "bg-gradient-to-r from-teal-500 to-emerald-500",
    iconWrapClass: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/70",
    badgeClass: "border-teal-200/80 bg-teal-50 text-teal-800",
    heroBgClass: "bg-gradient-to-br from-teal-50/80 via-white to-white",
  },
  DINNER: {
    icon: Moon,
    topBarClass: "bg-gradient-to-r from-indigo-400 to-violet-500",
    iconWrapClass: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70",
    badgeClass: "border-indigo-200/80 bg-indigo-50 text-indigo-800",
    heroBgClass: "bg-gradient-to-br from-indigo-50/80 via-white to-white",
  },
  SNACK_DESSERT: {
    icon: Cookie,
    topBarClass: "bg-gradient-to-r from-rose-400 to-pink-500",
    iconWrapClass: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/70",
    badgeClass: "border-rose-200/80 bg-rose-50 text-rose-800",
    heroBgClass: "bg-gradient-to-br from-rose-50/80 via-white to-white",
  },
};

export interface ShoppingCategoryThemeItem {
  icon: LucideIcon;
  iconWrapClass: string;
  headerTintClass: string;
}

export const SHOPPING_CATEGORY_THEME: Record<
  ShoppingCategory,
  ShoppingCategoryThemeItem
> = {
  PRODUCE: {
    icon: Carrot,
    iconWrapClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
    headerTintClass: "border-b border-emerald-100/80 bg-emerald-50/35",
  },
  MEAT_FISH: {
    icon: Beef,
    iconWrapClass: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/70",
    headerTintClass: "border-b border-rose-100/80 bg-rose-50/35",
  },
  DAIRY: {
    icon: Milk,
    iconWrapClass: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
    headerTintClass: "border-b border-sky-100/80 bg-sky-50/35",
  },
  BAKERY: {
    icon: Croissant,
    iconWrapClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
    headerTintClass: "border-b border-amber-100/80 bg-amber-50/35",
  },
  DRY_GOODS: {
    icon: Wheat,
    iconWrapClass: "bg-yellow-50 text-yellow-700 ring-1 ring-yellow-200/70",
    headerTintClass: "border-b border-yellow-100/80 bg-yellow-50/35",
  },
  SPICES: {
    icon: Flame,
    iconWrapClass: "bg-orange-50 text-orange-700 ring-1 ring-orange-200/70",
    headerTintClass: "border-b border-orange-100/80 bg-orange-50/35",
  },
  OTHER: {
    icon: Package,
    iconWrapClass: "bg-stone-100 text-stone-600 ring-1 ring-stone-200/80",
    headerTintClass: "border-b border-stone-200/60 bg-stone-50/50",
  },
};

export const PROTEIN_TYPE_BADGE_CLASS: Record<ProteinType, string> = {
  MEAT: "border-rose-200/80 bg-rose-50 text-rose-800",
  FISH: "border-sky-200/80 bg-sky-50 text-sky-800",
  VEGETARIAN: "border-emerald-200/80 bg-emerald-50 text-emerald-800",
};

export function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0];
  const second = parts[1];
  if (!first) {
    return "?";
  }
  if (!second) {
    return first.slice(0, 2).toUpperCase();
  }
  return `${first[0] ?? ""}${second[0] ?? ""}`.toUpperCase();
}
