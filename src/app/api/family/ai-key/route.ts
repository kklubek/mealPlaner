import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireOwnerSession } from "@/lib/auth";
import {
  buildFamilyAiKeySummary,
  encryptFamilyApiKeyForStorage,
} from "@/lib/ai/client";
import { OPENAI_API_KEY_REGEX } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { apiError } from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const updateFamilyAiKeySchema = z
  .object({
    apiKey: z
      .string({ required_error: "Podaj klucz API OpenAI." })
      .trim()
      .regex(
        OPENAI_API_KEY_REGEX,
        "Nieprawidłowy format klucza API OpenAI (klucz powinien zaczynać się od „sk-” i nie zawierać spacji).",
      ),
  })
  .strict();

export async function PUT(request: Request): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    const rate = checkRateLimit(
      `family-ai-key:${session.familyId}:${session.userId}`,
      RATE_LIMITS.FAMILY_AI_KEY.limit,
      RATE_LIMITS.FAMILY_AI_KEY.windowMs,
    );
    if (!rate.allowed) {
      return apiError(
        `Zbyt wiele zmian klucza API OpenAI w krótkim czasie. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
        429,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = updateFamilyAiKeySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowy format klucza API OpenAI.",
        400,
      );
    }

    const { encrypted, last4 } = encryptFamilyApiKeyForStorage(
      parsed.data.apiKey,
      session.familyId,
    );

    const updated = await prisma.family.update({
      where: { id: session.familyId },
      data: {
        openAiApiKeyEncrypted: encrypted,
        openAiApiKeyLast4: last4,
        openAiApiKeyUpdatedAt: new Date(),
      },
      select: {
        openAiApiKeyLast4: true,
        openAiApiKeyUpdatedAt: true,
      },
    });

    console.info(
      `[Security] Właściciel Rodziny zapisał indywidualny klucz OpenAI (familyId=${session.familyId}, userId=${session.userId}).`,
    );

    return NextResponse.json(
      {
        aiKey: buildFamilyAiKeySummary({
          hasEncryptedCustomKey: true,
          customKeyLast4: updated.openAiApiKeyLast4,
          customKeyUpdatedAt: updated.openAiApiKeyUpdatedAt,
          isOwner: true,
        }),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Security] Błąd podczas zapisywania indywidualnego klucza OpenAI Rodziny.");
    return apiError("Nie udało się zapisać klucza API OpenAI Rodziny.", 500);
  }
}

export async function DELETE(): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    const rate = checkRateLimit(
      `family-ai-key:${session.familyId}:${session.userId}`,
      RATE_LIMITS.FAMILY_AI_KEY.limit,
      RATE_LIMITS.FAMILY_AI_KEY.windowMs,
    );
    if (!rate.allowed) {
      return apiError(
        `Zbyt wiele zmian klucza API OpenAI w krótkim czasie. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
        429,
      );
    }

    await prisma.family.update({
      where: { id: session.familyId },
      data: {
        openAiApiKeyEncrypted: null,
        openAiApiKeyLast4: null,
        openAiApiKeyUpdatedAt: null,
      },
      select: { id: true },
    });

    console.info(
      `[Security] Właściciel Rodziny usunął indywidualny klucz OpenAI i przywrócił domyślny klucz serwera (familyId=${session.familyId}, userId=${session.userId}).`,
    );

    return NextResponse.json(
      {
        aiKey: buildFamilyAiKeySummary({
          hasEncryptedCustomKey: false,
          customKeyLast4: null,
          customKeyUpdatedAt: null,
          isOwner: true,
        }),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Security] Błąd podczas usuwania indywidualnego klucza OpenAI Rodziny.");
    return apiError("Nie udało się przywrócić domyślnego klucza serwera.", 500);
  }
}
