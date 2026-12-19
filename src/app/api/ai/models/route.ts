import { NextResponse } from "next/server";
import OpenAI from "openai";
import { AuthError, requireOwnerSession } from "@/lib/auth";
import { AiConfigError, getOpenAiClient } from "@/lib/ai/client";
import { filterAndSortOpenAiModels, type RawOpenAiModel } from "@/lib/ai/models";
import { apiError } from "@/lib/security";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    const burst = checkRateLimit(
      `ai-models-burst:${session.familyId}`,
      RATE_LIMITS.AI_BURST.limit,
      RATE_LIMITS.AI_BURST.windowMs,
    );
    if (!burst.allowed) {
      return apiError(
        `Zbyt wiele zapytań AI w krótkim czasie. Odczekaj ${burst.retryAfterSeconds} s.`,
        429,
      );
    }

    const hourly = checkRateLimit(
      `ai-hourly:${session.familyId}`,
      RATE_LIMITS.AI_HOURLY.limit,
      RATE_LIMITS.AI_HOURLY.windowMs,
    );
    if (!hourly.allowed) {
      return apiError(
        `Osiągnięto godzinny limit zapytań AI dla Rodziny. Spróbuj ponownie za ${hourly.retryAfterSeconds} s.`,
        429,
      );
    }

    const client = await getOpenAiClient(session.familyId);
    const page = await client.models.list();
    const rawModels: RawOpenAiModel[] = [];

    for await (const model of page) {
      rawModels.push({
        id: model.id,
        created: model.created,
        owned_by: model.owned_by,
      });
    }

    const models = filterAndSortOpenAiModels(rawModels);
    return NextResponse.json({ models }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof OpenAI.APIError) {
      console.error(`[AI] Błąd OpenAI API (status=${error.status ?? "unknown"}) podczas pobierania modeli.`);
      return apiError(
        error.status === 401
          ? "Klucz API OpenAI został odrzucony (401). Sprawdź klucz w zakładce Rodzina → Ustawienia AI."
          : "Nie udało się pobrać listy modeli z OpenAI. Sprawdź konfigurację klucza API w zakładce Rodzina → Ustawienia AI lub na serwerze.",
        502,
      );
    }
    console.error("[AI] Nieoczekiwany błąd podczas pobierania modeli.");
    return apiError("Wystąpił błąd podczas pobierania listy modeli AI.", 500);
  }
}
