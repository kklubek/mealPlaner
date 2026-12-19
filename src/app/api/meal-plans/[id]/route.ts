import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { addDays, formatUtcDate, parseUtcDate } from "@/lib/date-utils";
import { apiError } from "@/lib/security";
import {
  mealPlanEntryInclude,
  serializeMealPlanEntry,
} from "@/lib/meal-plan-entry-dto";
import {
  findPairedLeftoverEntry,
  type MealPlanEntryIdentity,
} from "@/lib/meal-plan-operations";
import { mealPlanEntryUpdateSchema } from "@/lib/ai/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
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

    const parsed = mealPlanEntryUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane aktualizacji wpisu.",
        400,
      );
    }

    const existing = await prisma.mealPlanEntry.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      select: {
        id: true,
        date: true,
        slot: true,
        dishId: true,
        customTitle: true,
        isLeftover: true,
      },
    });

    if (!existing) {
      return apiError("Nie znaleziono wpisu w kalendarzu.", 404);
    }

    if (parsed.data.dishId !== undefined) {
      const dish = await prisma.dish.findFirst({
        where: {
          id: parsed.data.dishId,
          familyId: session.familyId,
        },
        select: { id: true },
      });
      if (!dish) {
        return apiError("Wybrana potrawa nie należy do Twojej Rodziny.", 404);
      }
    }

    const updatedEntries = await prisma.$transaction(async (tx) => {
      const include = mealPlanEntryInclude(session.familyId);

      const updatedMainRaw = await tx.mealPlanEntry.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.date !== undefined
            ? { date: parseUtcDate(parsed.data.date) }
            : {}),
          ...(parsed.data.slot !== undefined ? { slot: parsed.data.slot } : {}),
          ...(parsed.data.dishId !== undefined
            ? { dishId: parsed.data.dishId, customTitle: null }
            : {}),
          ...(parsed.data.servings !== undefined
            ? { servings: parsed.data.servings }
            : {}),
          ...(parsed.data.isLeftover !== undefined
            ? { isLeftover: parsed.data.isLeftover }
            : {}),
          ...(parsed.data.notes !== undefined
            ? { notes: parsed.data.notes }
            : {}),
        },
        include,
      });

      const results = [serializeMealPlanEntry(updatedMainRaw, session.userId)];

      if (
        parsed.data.dishId !== undefined &&
        parsed.data.updatePairedLeftover &&
        !existing.isLeftover
      ) {
        const nextDateStr = addDays(formatUtcDate(existing.date), 1);
        const leftoverCandidates = await tx.mealPlanEntry.findMany({
          where: {
            familyId: session.familyId,
            date: parseUtcDate(nextDateStr),
            slot: existing.slot,
            isLeftover: true,
          },
          select: {
            id: true,
            date: true,
            slot: true,
            dishId: true,
            customTitle: true,
            isLeftover: true,
          },
        });

        const sourceIdentity: MealPlanEntryIdentity = {
          id: existing.id,
          date: formatUtcDate(existing.date),
          slot: existing.slot,
          dishId: existing.dishId,
          customTitle: existing.customTitle,
          isLeftover: existing.isLeftover,
        };
        const candidateIdentities: MealPlanEntryIdentity[] =
          leftoverCandidates.map((item) => ({
            id: item.id,
            date: formatUtcDate(item.date),
            slot: item.slot,
            dishId: item.dishId,
            customTitle: item.customTitle,
            isLeftover: item.isLeftover,
          }));

        const paired = findPairedLeftoverEntry(sourceIdentity, [
          sourceIdentity,
          ...candidateIdentities,
        ]);

        if (paired) {
          const updatedPairedRaw = await tx.mealPlanEntry.update({
            where: { id: paired.id },
            data: {
              dishId: parsed.data.dishId,
              customTitle: null,
            },
            include,
          });
          results.push(serializeMealPlanEntry(updatedPairedRaw, session.userId));
        }
      }

      return results;
    });

    return NextResponse.json(
      { entry: updatedEntries[0], updatedEntries },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas aktualizacji wpisu kalendarza.");
    return apiError("Nie udało się zaktualizować wpisu w kalendarzu.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const result = await prisma.mealPlanEntry.deleteMany({
      where: {
        id,
        familyId: session.familyId,
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono wpisu w kalendarzu.", 404);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas usuwania wpisu kalendarza.");
    return apiError("Nie udało się usunąć wpisu z kalendarza.", 500);
  }
}
