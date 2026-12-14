import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import {
  classifyDishProteinType,
  normalizeDietaryPreferences,
} from "@/lib/ai/meal-plan-protein";
import {
  addDays,
  formatUtcDate,
  getMondayOfWeek,
  getTodayDateString,
  parseUtcDate,
} from "@/lib/date-utils";
import { prisma } from "@/lib/prisma";
import { PlanClient } from "@/components/plan/plan-client";
import type {
  DishOptionDto,
  MealPlanEntryDto,
} from "@/components/plan/types";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const todayStr = getTodayDateString();
  const mondayStr = getMondayOfWeek(todayStr);
  const sundayStr = addDays(mondayStr, 6);

  const [family, entries, dishes] = await Promise.all([
    prisma.family.findUnique({
      where: { id: session.familyId },
      select: {
        defaultDiets: true,
        defaultServings: true,
        defaultMeatPercent: true,
        defaultMeatScope: true,
        defaultFishPreference: true,
        defaultMeatlessOrFishFriday: true,
        defaultAllowedMeatTypes: true,
      },
    }),
    prisma.mealPlanEntry.findMany({
      where: {
        familyId: session.familyId,
        date: {
          gte: parseUtcDate(mondayStr),
          lte: parseUtcDate(sundayStr),
        },
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: {
        dish: {
          select: {
            id: true,
            name: true,
            category: true,
            defaultServings: true,
            prepTimeMinutes: true,
          },
        },
      },
    }),
    prisma.dish.findMany({
      where: { familyId: session.familyId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
        defaultServings: true,
        prepTimeMinutes: true,
        tags: true,
        ingredients: {
          select: {
            name: true,
            shoppingCategory: true,
          },
        },
      },
    }),
  ]);

  const familyPreferences = normalizeDietaryPreferences(family);

  const initialEntries: MealPlanEntryDto[] = entries.map((entry) => ({
    id: entry.id,
    dishId: entry.dishId,
    customTitle: entry.customTitle,
    date: formatUtcDate(entry.date),
    slot: entry.slot,
    servings: entry.servings,
    isLeftover: entry.isLeftover,
    notes: entry.notes,
    dish: entry.dish,
  }));

  const dishOptions: DishOptionDto[] = dishes.map((dish) => ({
    id: dish.id,
    name: dish.name,
    category: dish.category,
    defaultServings: dish.defaultServings,
    prepTimeMinutes: dish.prepTimeMinutes,
    proteinType: classifyDishProteinType({
      name: dish.name,
      tags: dish.tags,
      ingredients: dish.ingredients,
    }),
  }));

  return (
    <PlanClient
      initialMonday={mondayStr}
      todayStr={todayStr}
      initialEntries={initialEntries}
      dishes={dishOptions}
      familyPreferences={familyPreferences}
    />
  );
}
