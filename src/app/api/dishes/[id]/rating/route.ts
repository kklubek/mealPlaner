import { NextResponse } from "next/server";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { dishRatingUpsertSchema } from "@/lib/ai/schemas";
import {
  computeDishRatingSummary,
  type DishRatingItemDto,
} from "@/lib/dish-ratings";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function fetchDishRatingsPayload(
  dishId: string,
  familyId: string,
  currentUserId: string,
): Promise<{
  ratingSummary: ReturnType<typeof computeDishRatingSummary>;
  ratings: DishRatingItemDto[];
}> {
  const rows = await prisma.dishRating.findMany({
    where: {
      dishId,
      familyId,
    },
    orderBy: { updatedAt: "desc" },
    select: {
      userId: true,
      score: true,
      updatedAt: true,
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  const ratings: DishRatingItemDto[] = rows.map((row) => ({
    userId: row.userId,
    userName: row.user.name,
    score: row.score,
    updatedAt: row.updatedAt.toISOString(),
  }));

  const ratingSummary = computeDishRatingSummary(rows, currentUserId);

  return { ratingSummary, ratings };
}

export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = dishRatingUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowa wartość oceny.",
        400,
      );
    }

    const dish = await prisma.dish.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      select: { id: true },
    });

    if (!dish) {
      return apiError("Nie znaleziono potrawy.", 404);
    }

    await prisma.dishRating.upsert({
      where: {
        dishId_userId: {
          dishId: dish.id,
          userId: session.userId,
        },
      },
      create: {
        familyId: session.familyId,
        dishId: dish.id,
        userId: session.userId,
        score: parsed.data.score,
      },
      update: {
        score: parsed.data.score,
      },
    });

    const payload = await fetchDishRatingsPayload(
      dish.id,
      session.familyId,
      session.userId,
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[DishRating] Błąd podczas zapisywania oceny potrawy.");
    return apiError("Nie udało się zapisać oceny potrawy.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const dish = await prisma.dish.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      select: { id: true },
    });

    if (!dish) {
      return apiError("Nie znaleziono potrawy.", 404);
    }

    await prisma.dishRating.deleteMany({
      where: {
        dishId: dish.id,
        familyId: session.familyId,
        userId: session.userId,
      },
    });

    const payload = await fetchDishRatingsPayload(
      dish.id,
      session.familyId,
      session.userId,
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[DishRating] Błąd podczas usuwania oceny potrawy.");
    return apiError("Nie udało się usunąć oceny potrawy.", 500);
  }
}
