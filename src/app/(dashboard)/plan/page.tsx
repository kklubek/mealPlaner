import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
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

  const [entries, dishes] = await Promise.all([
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
      },
    }),
  ]);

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

  const dishOptions: DishOptionDto[] = dishes;

  return (
    <PlanClient
      initialMonday={mondayStr}
      todayStr={todayStr}
      initialEntries={initialEntries}
      dishes={dishOptions}
    />
  );
}
