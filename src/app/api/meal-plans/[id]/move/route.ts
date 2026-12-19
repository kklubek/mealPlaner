import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { mealPlanMoveSchema } from "@/lib/ai/schemas";
import { addDays, formatUtcDate, parseUtcDate } from "@/lib/date-utils";
import {
  mealPlanEntryInclude,
  serializeMealPlanEntry,
} from "@/lib/meal-plan-entry-dto";
import {
  computeMovedPairedLeftoverDate,
  findPairedLeftoverEntry,
  type MealPlanEntryIdentity,
} from "@/lib/meal-plan-operations";
import { apiError } from "@/lib/security";

interface RouteContext {
  params: Promise<{ id: string }>;
}

class MoveValidationError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function POST(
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

    const parsed = mealPlanMoveSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ??
          "Nieprawidłowe dane przenoszenia posiłku.",
        400,
      );
    }

    const {
      targetDate,
      targetSlot: requestedTargetSlot,
      movePairedLeftover,
      swapWithEntryId,
      isLeftover,
    } = parsed.data;

    const resultEntries = await prisma.$transaction(async (tx) => {
      const include = mealPlanEntryInclude(session.familyId);

      const source = await tx.mealPlanEntry.findFirst({
        where: {
          id,
          familyId: session.familyId,
        },
        include,
      });

      if (!source) {
        throw new MoveValidationError(
          "Nie znaleziono wpisu źródłowego w kalendarzu.",
          404,
        );
      }

      const sourceDateStr = formatUtcDate(source.date);
      const effectiveTargetSlot = requestedTargetSlot ?? source.slot;

      if (
        !swapWithEntryId &&
        targetDate === sourceDateStr &&
        effectiveTargetSlot === source.slot &&
        isLeftover === undefined
      ) {
        return [serializeMealPlanEntry(source, session.userId)];
      }

      let pairedIdToMove: string | null = null;
      if (movePairedLeftover && !source.isLeftover) {
        const nextDateStr = addDays(sourceDateStr, 1);
        const candidates = await tx.mealPlanEntry.findMany({
          where: {
            familyId: session.familyId,
            date: parseUtcDate(nextDateStr),
            slot: source.slot,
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
          id: source.id,
          date: sourceDateStr,
          slot: source.slot,
          dishId: source.dishId,
          customTitle: source.customTitle,
          isLeftover: source.isLeftover,
        };
        const candidateIdentities: MealPlanEntryIdentity[] = candidates.map(
          (item) => ({
            id: item.id,
            date: formatUtcDate(item.date),
            slot: item.slot,
            dishId: item.dishId,
            customTitle: item.customTitle,
            isLeftover: item.isLeftover,
          }),
        );

        const paired = findPairedLeftoverEntry(sourceIdentity, [
          sourceIdentity,
          ...candidateIdentities,
        ]);
        if (paired) {
          pairedIdToMove = paired.id;
        }
      }

      if (swapWithEntryId) {
        if (swapWithEntryId === source.id) {
          throw new MoveValidationError(
            "Nie można zamienić posiłku z samym sobą.",
            400,
          );
        }

        const target = await tx.mealPlanEntry.findFirst({
          where: {
            id: swapWithEntryId,
            familyId: session.familyId,
          },
          select: {
            id: true,
            date: true,
            slot: true,
          },
        });

        if (!target) {
          throw new MoveValidationError(
            "Nie znaleziono docelowego posiłku do zamiany miejscami.",
            404,
          );
        }

        const updatedSource = await tx.mealPlanEntry.update({
          where: { id: source.id },
          data: {
            date: target.date,
            slot: target.slot,
            ...(isLeftover !== undefined ? { isLeftover } : {}),
          },
          include,
        });

        const updatedTarget = await tx.mealPlanEntry.update({
          where: { id: target.id },
          data: {
            date: source.date,
            slot: source.slot,
          },
          include,
        });

        const entries = [
          serializeMealPlanEntry(updatedSource, session.userId),
          serializeMealPlanEntry(updatedTarget, session.userId),
        ];

        if (pairedIdToMove && pairedIdToMove !== target.id) {
          const movedPairedDate = computeMovedPairedLeftoverDate(
            formatUtcDate(target.date),
          );
          const updatedPaired = await tx.mealPlanEntry.update({
            where: { id: pairedIdToMove },
            data: {
              date: parseUtcDate(movedPairedDate),
              slot: target.slot,
            },
            include,
          });
          entries.push(serializeMealPlanEntry(updatedPaired, session.userId));
        }

        return entries;
      }

      const updatedSource = await tx.mealPlanEntry.update({
        where: { id: source.id },
        data: {
          date: parseUtcDate(targetDate),
          slot: effectiveTargetSlot,
          ...(isLeftover !== undefined ? { isLeftover } : {}),
        },
        include,
      });

      const entries = [serializeMealPlanEntry(updatedSource, session.userId)];

      if (pairedIdToMove) {
        const movedPairedDate = computeMovedPairedLeftoverDate(targetDate);
        const updatedPaired = await tx.mealPlanEntry.update({
          where: { id: pairedIdToMove },
          data: {
            date: parseUtcDate(movedPairedDate),
            slot: effectiveTargetSlot,
          },
          include,
        });
        entries.push(serializeMealPlanEntry(updatedPaired, session.userId));
      }

      return entries;
    });

    return NextResponse.json({ entries: resultEntries }, { status: 200 });
  } catch (error) {
    if (error instanceof MoveValidationError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas przenoszenia wpisu kalendarza.");
    return apiError("Nie udało się przenieść posiłku w kalendarzu.", 500);
  }
}
