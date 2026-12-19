import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { computeDishRatingSummary } from "@/lib/dish-ratings";
import { prisma } from "@/lib/prisma";
import { DishesListClient } from "@/components/dishes/dishes-list-client";
import type { DishDto } from "@/components/dishes/types";

export const dynamic = "force-dynamic";

export default async function DishesPage() {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const dishes = await prisma.dish.findMany({
    where: { familyId: session.familyId },
    orderBy: { updatedAt: "desc" },
    include: {
      ingredients: {
        orderBy: { id: "asc" },
      },
      ratings: {
        where: { familyId: session.familyId },
        select: { userId: true, score: true },
      },
    },
  });

  const tagSet = new Set<string>();
  const initialDishes: DishDto[] = dishes.map((dish) => {
    for (const tag of dish.tags) {
      tagSet.add(tag);
    }
    return {
      id: dish.id,
      name: dish.name,
      category: dish.category,
      defaultServings: dish.defaultServings,
      prepTimeMinutes: dish.prepTimeMinutes,
      instructions: dish.instructions,
      sourceUrl: dish.sourceUrl,
      tags: dish.tags,
      ingredients: dish.ingredients.map((item) => ({
        id: item.id,
        name: item.name,
        amount: item.amount,
        unit: item.unit,
        shoppingCategory: item.shoppingCategory,
      })),
      ratingSummary: computeDishRatingSummary(dish.ratings, session.userId),
      createdAt: dish.createdAt.toISOString(),
      updatedAt: dish.updatedAt.toISOString(),
    };
  });

  const availableTags = Array.from(tagSet).sort((a, b) => a.localeCompare(b, "pl"));

  return <DishesListClient initialDishes={initialDishes} availableTags={availableTags} />;
}
