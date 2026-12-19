import { NextResponse, after } from "next/server";
import { AuthError, requireFamilySession } from "@/lib/auth";
import {
  AiConfigError,
  assertOpenAiKeyConfigured,
  resolveAiModel,
} from "@/lib/ai/client";
import {
  executeMealPlanJob,
  expireStaleMealPlanJobs,
} from "@/lib/ai/meal-plan-runner";
import { weeklyPlanRequestSchema } from "@/lib/ai/schemas";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { apiError } from "@/lib/security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    await expireStaleMealPlanJobs(session.familyId);

    const activeJob = await prisma.aiMealPlanJob.findFirst({
      where: {
        familyId: session.familyId,
        status: "PENDING",
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        model: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        activeJob: activeJob
          ? {
              jobId: activeJob.id,
              status: activeJob.status,
              model: activeJob.model,
              createdAt: activeJob.createdAt.toISOString(),
            }
          : null,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[AI] Nieoczekiwany błąd w GET /api/ai/meal-plan.");
    return apiError("Nie udało się sprawdzić statusu planera AI.", 500);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    const burst = checkRateLimit(
      `ai-meal-plan-burst:${session.familyId}`,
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

    const parsedRequest = weeklyPlanRequestSchema.safeParse(body);
    if (!parsedRequest.success) {
      return apiError(
        parsedRequest.error.issues[0]?.message ?? "Nieprawidłowe parametry auto-planera.",
        400,
      );
    }

    const params = parsedRequest.data;
    await assertOpenAiKeyConfigured(session.familyId);
    const { model } = await resolveAiModel(session.familyId);

    if (params.source === "DB_ONLY") {
      const dishesCount = await prisma.dish.count({
        where: { familyId: session.familyId },
      });
      if (dishesCount === 0) {
        return apiError(
          "Domowa baza potraw jest pusta. Dodaj najpierw potrawy albo wybierz tryb „Miks” lub „Tylko nowości AI”.",
          400,
        );
      }
    }

    await expireStaleMealPlanJobs(session.familyId);

    const existingPending = await prisma.aiMealPlanJob.findFirst({
      where: {
        familyId: session.familyId,
        status: "PENDING",
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (existingPending) {
      return NextResponse.json(
        {
          error: "Trwa już generowanie planu dla Twojej Rodziny.",
          activeJobId: existingPending.id,
        },
        { status: 409, headers: NO_STORE_HEADERS },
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

    const job = await prisma.aiMealPlanJob.create({
      data: {
        familyId: session.familyId,
        createdById: session.userId,
        status: "PENDING",
        model,
      },
      select: {
        id: true,
        status: true,
        model: true,
        createdAt: true,
      },
    });

    after(async () => {
      await executeMealPlanJob({
        jobId: job.id,
        familyId: session.familyId,
        model,
        params,
      });
    });

    return NextResponse.json(
      {
        jobId: job.id,
        status: job.status,
        model: job.model,
        createdAt: job.createdAt.toISOString(),
      },
      { status: 202, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    console.error("[AI] Nieoczekiwany błąd w POST /api/ai/meal-plan.");
    return apiError("Wystąpił błąd podczas automatycznego planowania tygodnia.", 500);
  }
}
