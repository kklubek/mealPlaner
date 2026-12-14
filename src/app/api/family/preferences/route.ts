import { NextResponse } from "next/server";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { normalizeDietaryPreferences } from "@/lib/ai/meal-plan-protein";
import { familyDietaryPreferencesSchema } from "@/lib/ai/schemas";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = familyDietaryPreferencesSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ??
          "Nieprawidłowe preferencje żywieniowe Rodziny.",
        400,
      );
    }

    const normalized = normalizeDietaryPreferences(parsed.data);

    const updated = await prisma.family.update({
      where: { id: session.familyId },
      data: {
        defaultDiets: normalized.defaultDiets,
        defaultServings: normalized.defaultServings,
        defaultMeatPercent: normalized.defaultMeatPercent,
        defaultMeatScope: normalized.defaultMeatScope,
        defaultFishPreference: normalized.defaultFishPreference,
        defaultMeatlessOrFishFriday: normalized.defaultMeatlessOrFishFriday,
        defaultAllowedMeatTypes: normalized.defaultAllowedMeatTypes,
      },
      select: {
        defaultDiets: true,
        defaultServings: true,
        defaultMeatPercent: true,
        defaultMeatScope: true,
        defaultFishPreference: true,
        defaultMeatlessOrFishFriday: true,
        defaultAllowedMeatTypes: true,
      },
    });

    return NextResponse.json(
      { preferences: normalizeDietaryPreferences(updated) },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas aktualizacji preferencji żywieniowych Rodziny.");
    return apiError(
      "Nie udało się zapisać preferencji żywieniowych Rodziny.",
      500,
    );
  }
}
