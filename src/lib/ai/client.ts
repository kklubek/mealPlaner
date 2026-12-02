import OpenAI from "openai";
import { getDefaultOpenAiModel, getOpenAiApiKey } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { MODEL_ID_REGEX } from "@/lib/security";

export class AiConfigError extends Error {
  public readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AiConfigError";
    this.status = status;
  }
}

export function getOpenAiClient(familyId: string): OpenAI {
  void familyId;
  const apiKey = getOpenAiApiKey();
  return new OpenAI({
    apiKey,
    timeout: 45_000,
    maxRetries: 1,
  });
}

export async function resolveAiModel(
  familyId: string,
): Promise<{ model: string; source: "family" | "default" }> {
  const family = await prisma.family.findUnique({
    where: { id: familyId },
    select: { aiModel: true },
  });

  const familyModel = family?.aiModel?.trim();
  if (familyModel && MODEL_ID_REGEX.test(familyModel)) {
    return { model: familyModel, source: "family" };
  }

  const defaultModel = getDefaultOpenAiModel();
  if (defaultModel) {
    return { model: defaultModel, source: "default" };
  }

  throw new AiConfigError(
    "Nie skonfigurowano modelu AI. Przejdź do zakładki Rodzina → Ustawienia AI i wybierz model.",
    400,
  );
}
