import { NextResponse } from "next/server";
import OpenAI from "openai";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { AiConfigError } from "@/lib/ai/client";
import { generateSingleSlotReplacement } from "@/lib/ai/meal-plan-slot-swap";
import { swapDraftSlotRequestSchema } from "@/lib/ai/schemas";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { apiError } from "@/lib/security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    const burst = checkRateLimit(
      `ai-meal-plan-swap-burst:${session.familyId}`,
      RATE_LIMITS.AI_BURST.limit,
      RATE_LIMITS.AI_BURST.windowMs,
    );
    if (!burst.allowed) {
      return apiError(
        `Zbyt wiele zapytań AI w krótkim czasie. Odczekaj ${burst.retryAfterSeconds} s.`,
        429,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsedRequest = swapDraftSlotRequestSchema.safeParse(body);
    if (!parsedRequest.success) {
      return apiError(
        parsedRequest.error.issues[0]?.message ??
          "Nieprawidłowe parametry podmiany posiłku.",
        400,
      );
    }

    const result = await generateSingleSlotReplacement(session.familyId, {
      ...parsedRequest.data,
      logContext: "/api/ai/meal-plan/swap-slot",
    });

    if (!result.ok) {
      return apiError(result.message, result.status);
    }

    return NextResponse.json(
      {
        model: result.model,
        entry: result.entry,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof OpenAI.APIError) {
      console.error(
        `[AI] Błąd OpenAI API (status=${error.status ?? "unknown"}) w /api/ai/meal-plan/swap-slot.`,
      );
      return apiError(
        error.status === 401
          ? "Klucz API OpenAI został odrzucony (401). Sprawdź klucz w zakładce Rodzina → Ustawienia AI."
          : "Nie udało się wygenerować alternatywnego posiłku z OpenAI. Sprawdź model w Ustawieniach AI.",
        502,
      );
    }
    console.error("[AI] Nieoczekiwany błąd w POST /api/ai/meal-plan/swap-slot.");
    return apiError(
      "Wystąpił błąd podczas generowania alternatywnej propozycji posiłku.",
      500,
    );
  }
}
