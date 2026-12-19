import { NextResponse } from "next/server";
import OpenAI from "openai";
import { z } from "zod";
import { AuthError, requireOwnerSession } from "@/lib/auth";
import {
  AiConfigError,
  getOpenAiClientWithSource,
  resolveAiModel,
} from "@/lib/ai/client";
import { apiError, MODEL_ID_REGEX } from "@/lib/security";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

const testAiSchema = z.object({
  model: z
    .string()
    .trim()
    .regex(MODEL_ID_REGEX, "Nieprawidłowy identyfikator modelu AI.")
    .optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    const burst = checkRateLimit(
      `ai-test-burst:${session.familyId}`,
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

    let body: unknown = {};
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        body = JSON.parse(rawText);
      } catch {
        return apiError("Nieprawidłowy format danych JSON.", 400);
      }
    }

    const parsed = testAiSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowy identyfikator modelu AI.",
        400,
      );
    }

    const modelToTest = parsed.data.model
      ? parsed.data.model
      : (await resolveAiModel(session.familyId)).model;

    const { client, keySource } = await getOpenAiClientWithSource(session.familyId);
    const startedAt = Date.now();

    const response = await client.responses.create({
      model: modelToTest,
      instructions: "Odpowiedz wyłącznie jednym słowem: OK",
      input: "Test połączenia z aplikacją Planer Posiłków.",
      max_output_tokens: 16,
    });

    const latencyMs = Date.now() - startedAt;

    return NextResponse.json(
      {
        ok: true,
        model: modelToTest,
        keySource,
        latencyMs,
        outputText: response.output_text?.trim() || "OK",
        message: "Połączenie z OpenAI działa prawidłowo.",
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof OpenAI.APIError) {
      console.error(`[AI] Błąd testu OpenAI (status=${error.status ?? "unknown"}).`);
      if (error.status === 401) {
        return apiError(
          "Klucz API OpenAI jest nieprawidłowy lub wygasł. Sprawdź klucz w zakładce Rodzina → Ustawienia AI.",
          502,
        );
      }
      const status = error.status === 400 || error.status === 404 ? 400 : 502;
      return apiError(
        status === 400
          ? "Wybrany model nie odpowiedział poprawnie lub nie obsługuje Responses API. Wybierz inny model."
          : "Nie udało się połączyć z OpenAI. Sprawdź klucz API oraz dostępność usługi.",
        status,
      );
    }
    console.error("[AI] Nieoczekiwany błąd podczas testu połączenia AI.");
    return apiError("Wystąpił błąd podczas testowania połączenia z AI.", 500);
  }
}
