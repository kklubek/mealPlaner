import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import {
  computeDishRatingSummary,
  EMPTY_RATING_SUMMARY,
} from "@/lib/dish-ratings";
import { dishCategorySchema, dishPayloadSchema } from "@/lib/ai/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { searchParams } = new URL(request.url);

    const query = searchParams.get("q")?.trim() ?? "";
    const categoryParam = searchParams.get("category")?.trim() ?? "";
    const tagParam = searchParams.get("tag")?.trim() ?? "";

    const where: Prisma.DishWhereInput = {
      familyId: session.familyId,
    };

    if (categoryParam) {
      const parsedCategory = dishCategorySchema.safeParse(categoryParam);
      if (!parsedCategory.success) {
        return apiError("Nieprawidłowy filtr kategorii potrawy.", 400);
      }
      where.category = parsedCategory.data;
    }

    if (tagParam) {
      where.tags = { has: tagParam };
    }

    if (query) {
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { ingredients: { some: { name: { contains: query, mode: "insensitive" } } } },
      ];
    }

    const [rawDishes, allFamilyTagRows] = await Promise.all([
      prisma.dish.findMany({
        where,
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
      }),
      prisma.dish.findMany({
        where: { familyId: session.familyId },
        select: { tags: true },
      }),
    ]);

    const dishes = rawDishes.map(({ ratings, ...dish }) => ({
      ...dish,
      ratingSummary: computeDishRatingSummary(ratings, session.userId),
    }));

    const tagSet = new Set<string>();
    for (const row of allFamilyTagRows) {
      for (const tag of row.tags) {
        tagSet.add(tag);
      }
    }

    const availableTags = Array.from(tagSet).sort((a, b) =>
      a.localeCompare(b, "pl"),
    );

    return NextResponse.json({ dishes, availableTags }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Dishes] Błąd podczas pobierania listy potraw.");
    return apiError("Nie udało się pobrać listy potraw.", 500);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = dishPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane potrawy.",
        400,
      );
    }

    const {
      name,
      category,
      defaultServings,
      prepTimeMinutes,
      instructions,
      sourceUrl,
      tags,
      ingredients,
    } = parsed.data;

    const dish = await prisma.dish.create({
      data: {
        familyId: session.familyId,
        name,
        category,
        defaultServings,
        prepTimeMinutes: prepTimeMinutes ?? null,
        instructions: instructions ?? null,
        sourceUrl: sourceUrl ?? null,
        tags,
        ingredients: {
          create: ingredients.map((item) => ({
            name: item.name,
            amount: item.amount,
            unit: item.unit,
            shoppingCategory: item.shoppingCategory,
          })),
        },
      },
      include: {
        ingredients: {
          orderBy: { id: "asc" },
        },
      },
    });

    return NextResponse.json(
      {
        dish: {
          ...dish,
          ratingSummary: EMPTY_RATING_SUMMARY,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Dishes] Błąd podczas tworzenia potrawy.");
    return apiError("Nie udało się zapisać potrawy.", 500);
  }
}
