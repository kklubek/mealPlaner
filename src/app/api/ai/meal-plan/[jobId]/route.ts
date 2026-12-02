import { NextResponse } from "next/server";
import { AuthError, requireFamilySession } from "@/lib/auth";
import {
  expireStaleMealPlanJobs,
  parseStoredDraft,
} from "@/lib/ai/meal-plan-runner";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { jobId: rawJobId } = await context.params;
    const jobId = rawJobId.trim();

    if (jobId.length < 1 || jobId.length > 64) {
      return apiError("Nieprawidłowy identyfikator zadania.", 400);
    }

    await expireStaleMealPlanJobs(session.familyId);

    const job = await prisma.aiMealPlanJob.findFirst({
      where: {
        id: jobId,
        familyId: session.familyId,
      },
      select: {
        id: true,
        status: true,
        model: true,
        resultJson: true,
        errorMessage: true,
        createdAt: true,
      },
    });

    if (!job) {
      return NextResponse.json(
        { error: "Nie znaleziono zadania generowania planu." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    if (job.status === "PENDING") {
      return NextResponse.json(
        {
          jobId: job.id,
          status: "PENDING",
          model: job.model,
          createdAt: job.createdAt.toISOString(),
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    if (job.status === "FAILED") {
      return NextResponse.json(
        {
          jobId: job.id,
          status: "FAILED",
          model: job.model,
          error:
            job.errorMessage ?? "Nie udało się wygenerować planu tygodniowego.",
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    const draft = parseStoredDraft(job.resultJson);
    if (!draft) {
      return NextResponse.json(
        {
          jobId: job.id,
          status: "FAILED",
          model: job.model,
          error:
            "Zapisany szkic planu ma nieprawidłowy format. Wygeneruj plan ponownie.",
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        jobId: job.id,
        status: "COMPLETED",
        model: job.model,
        draft,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[AI] Nieoczekiwany błąd w GET /api/ai/meal-plan/[jobId].");
    return apiError("Wystąpił błąd podczas sprawdzania statusu planu.", 500);
  }
}
