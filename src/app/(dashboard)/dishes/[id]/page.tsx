import { notFound, redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import {
  computeDishRatingSummary,
  type DishRatingItemDto,
} from "@/lib/dish-ratings";
import { prisma } from "@/lib/prisma";
import { DishDetailClient } from "@/components/dishes/dish-detail-client";
import type { DishDto } from "@/components/dishes/types";

export const dynamic = "force-dynamic";

interface DishDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function DishDetailPage({ params }: DishDetailPageProps) {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const { id } = await params;

  const dish = await prisma.dish.findFirst({
    where: {
      id,
      familyId: session.familyId,
    },
    include: {
      ingredients: {
        orderBy: { id: "asc" },
      },
      ratings: {
        where: { familyId: session.familyId },
        orderBy: { updatedAt: "desc" },
        select: {
          userId: true,
          score: true,
          updatedAt: true,
          user: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!dish) {
    notFound();
  }

  const ratings: DishRatingItemDto[] = dish.ratings.map((row) => ({
    userId: row.userId,
    userName: row.user.name,
    score: row.score,
    updatedAt: row.updatedAt.toISOString(),
  }));

  const initialDish: DishDto = {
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
    ratings,
    createdAt: dish.createdAt.toISOString(),
    updatedAt: dish.updatedAt.toISOString(),
  };

  return (
    <DishDetailClient
      initialDish={initialDish}
      currentUserId={session.userId}
    />
  );
}
