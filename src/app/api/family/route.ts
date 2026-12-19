import { NextResponse } from "next/server";
import { z } from "zod";
import { buildFamilyAiKeySummary } from "@/lib/ai/client";
import { normalizeDietaryPreferences } from "@/lib/ai/meal-plan-protein";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession, requireOwnerSession } from "@/lib/auth";
import { getDefaultOpenAiModel } from "@/lib/env";
import { apiError, MODEL_ID_REGEX } from "@/lib/security";

export const dynamic = "force-dynamic";

const updateFamilySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nazwa Rodziny musi mieć co najmniej 2 znaki.")
      .max(80, "Nazwa Rodziny może mieć maksymalnie 80 znaków.")
      .optional(),
    aiModel: z
      .union([
        z.literal(""),
        z.null(),
        z
          .string()
          .trim()
          .regex(MODEL_ID_REGEX, "Nieprawidłowy identyfikator modelu AI."),
      ])
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.aiModel !== undefined, {
    message: "Brak pól do aktualizacji.",
  });

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    const family = await prisma.family.findUnique({
      where: { id: session.familyId },
      select: {
        id: true,
        name: true,
        inviteCode: true,
        aiModel: true,
        openAiApiKeyEncrypted: true,
        openAiApiKeyLast4: true,
        openAiApiKeyUpdatedAt: true,
        defaultDiets: true,
        defaultServings: true,
        defaultMeatPercent: true,
        defaultMeatScope: true,
        defaultFishPreference: true,
        defaultMeatlessOrFishFriday: true,
        defaultAllowedMeatTypes: true,
        createdAt: true,
        members: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true,
          },
        },
      },
    });

    if (!family) {
      return apiError("Nie znaleziono Rodziny.", 404);
    }

    const defaultAiModel = getDefaultOpenAiModel();
    const effectiveAiModel = family.aiModel || defaultAiModel || null;
    const preferences = normalizeDietaryPreferences(family);
    const aiKey = buildFamilyAiKeySummary({
      hasEncryptedCustomKey: Boolean(family.openAiApiKeyEncrypted),
      customKeyLast4: family.openAiApiKeyLast4,
      customKeyUpdatedAt: family.openAiApiKeyUpdatedAt,
      isOwner: session.role === "OWNER",
    });

    return NextResponse.json(
      {
        family: {
          id: family.id,
          name: family.name,
          inviteCode: session.role === "OWNER" ? family.inviteCode : null,
          aiModel: family.aiModel,
          defaultAiModel,
          effectiveAiModel,
          aiKey,
          preferences,
          createdAt: family.createdAt,
          members: family.members,
        },
        currentUser: {
          id: session.userId,
          role: session.role,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas pobierania danych Rodziny.");
    return apiError("Nie udało się pobrać danych Rodziny.", 500);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = updateFamilySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane aktualizacji.",
        400,
      );
    }

    const updateData: { name?: string; aiModel?: string | null } = {};
    if (parsed.data.name !== undefined) {
      updateData.name = parsed.data.name;
    }
    if (parsed.data.aiModel !== undefined) {
      updateData.aiModel =
        parsed.data.aiModel === "" || parsed.data.aiModel === null
          ? null
          : parsed.data.aiModel;
    }

    const updated = await prisma.family.update({
      where: { id: session.familyId },
      data: updateData,
      select: {
        id: true,
        name: true,
        aiModel: true,
      },
    });

    const defaultAiModel = getDefaultOpenAiModel();

    return NextResponse.json({
      family: {
        ...updated,
        defaultAiModel,
        effectiveAiModel: updated.aiModel || defaultAiModel || null,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas aktualizacji ustawień Rodziny.");
    return apiError("Nie udało się zaktualizować ustawień Rodziny.", 500);
  }
}
