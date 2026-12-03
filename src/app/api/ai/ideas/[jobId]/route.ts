import { NextResponse } from "next/server";
import { AuthError, requireFamilySession } from "@/lib/auth";
import {
  expireStaleIdeasJobs,
  parseStoredIdeasResult,
} from "@/lib/ai/ideas-runner";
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

    await expireStaleIdeasJobs(session.familyId);

    const job = await prisma.aiIdeasJob.findFirst({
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
        { error: "Nie znaleziono zadania generowania pomysłów." },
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
          error: job.errorMessage ?? "Nie udało się wygenerować pomysłów AI.",
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    const result = parseStoredIdeasResult(job.resultJson);
    if (!result) {
      return NextResponse.json(
        {
          jobId: job.id,
          status: "FAILED",
          model: job.model,
          error:
            "Zapisane propozycje AI mają nieprawidłowy format. Wygeneruj pomysły ponownie.",
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        jobId: job.id,
        status: "COMPLETED",
        model: job.model,
        ideas: result.ideas,
        webSources: result.webSources,
        webSearchFallbackUsed: result.webSearchFallbackUsed,
        usedTasteProfile: result.usedTasteProfile,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[AI] Nieoczekiwany błąd w GET /api/ai/ideas/[jobId].");
    return apiError("Nie udało się pobrać statusu generowania pomysłów AI.", 500);
  }
}
