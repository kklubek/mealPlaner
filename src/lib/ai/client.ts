import OpenAI from "openai";
import {
  CryptoError,
  decryptFamilyOpenAiKey,
  encryptFamilyOpenAiKey,
  extractOpenAiKeyLast4,
} from "@/lib/crypto";
import {
  getDefaultOpenAiModel,
  getEncryptionKey,
  getServerOpenAiApiKey,
  getSessionSecretRaw,
  hasServerOpenAiApiKey,
} from "@/lib/env";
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

export interface OpenAiClientOptions {
  timeoutMs?: number;
}

export type FamilyAiKeySource = "family" | "server" | "none";

export interface FamilyAiKeySummary {
  source: FamilyAiKeySource;
  hasCustomKey: boolean;
  hasServerKey: boolean;
  customKeyLast4: string | null;
  customKeyUpdatedAt: string | null;
}

export function buildFamilyAiKeySummary(args: {
  hasEncryptedCustomKey: boolean;
  customKeyLast4: string | null;
  customKeyUpdatedAt: Date | null;
  isOwner: boolean;
}): FamilyAiKeySummary {
  const hasCustomKey = args.hasEncryptedCustomKey;
  const hasServerKey = hasServerOpenAiApiKey();
  const source: FamilyAiKeySource = hasCustomKey
    ? "family"
    : hasServerKey
      ? "server"
      : "none";

  return {
    source,
    hasCustomKey,
    hasServerKey,
    customKeyLast4: hasCustomKey && args.isOwner ? args.customKeyLast4 : null,
    customKeyUpdatedAt:
      hasCustomKey && args.customKeyUpdatedAt
        ? args.customKeyUpdatedAt.toISOString()
        : null,
  };
}

export function encryptFamilyApiKeyForStorage(
  apiKey: string,
  familyId: string,
): { encrypted: string; last4: string } {
  const encrypted = encryptFamilyOpenAiKey(apiKey, familyId, {
    encryptionKey: getEncryptionKey(),
    sessionSecret: getSessionSecretRaw(),
  });
  return {
    encrypted,
    last4: extractOpenAiKeyLast4(apiKey),
  };
}

async function resolveOpenAiApiKey(
  familyId: string,
): Promise<{ apiKey: string; keySource: "family" | "server" }> {
  const family = await prisma.family.findUnique({
    where: { id: familyId },
    select: { openAiApiKeyEncrypted: true },
  });

  if (family?.openAiApiKeyEncrypted) {
    try {
      const decryptedKey = decryptFamilyOpenAiKey(
        family.openAiApiKeyEncrypted,
        familyId,
        {
          encryptionKey: getEncryptionKey(),
          sessionSecret: getSessionSecretRaw(),
        },
      );
      return { apiKey: decryptedKey, keySource: "family" };
    } catch (error) {
      const reason = error instanceof CryptoError ? error.message : "unknown_crypto_error";
      console.error(
        `[AI] Nie udało się odszyfrować klucza API Rodziny (${familyId}): ${reason}`,
      );
      throw new AiConfigError(
        "Nie udało się odszyfrować indywidualnego klucza OpenAI Rodziny. Zapisz klucz ponownie w zakładce Rodzina → Ustawienia AI lub przywróć klucz serwera.",
        500,
      );
    }
  }

  const serverKey = getServerOpenAiApiKey();
  if (serverKey) {
    return { apiKey: serverKey, keySource: "server" };
  }

  throw new AiConfigError(
    "Brak skonfigurowanego klucza API OpenAI. Dodaj własny klucz w zakładce Rodzina → Ustawienia AI lub skonfiguruj OPENAI_API_KEY na serwerze.",
    400,
  );
}

export async function assertOpenAiKeyConfigured(familyId: string): Promise<void> {
  await resolveOpenAiApiKey(familyId);
}

export async function getOpenAiClientWithSource(
  familyId: string,
  options?: OpenAiClientOptions,
): Promise<{ client: OpenAI; keySource: "family" | "server" }> {
  const { apiKey, keySource } = await resolveOpenAiApiKey(familyId);
  return {
    client: new OpenAI({
      apiKey,
      timeout: options?.timeoutMs ?? 45_000,
      maxRetries: 1,
    }),
    keySource,
  };
}

export async function getOpenAiClient(
  familyId: string,
  options?: OpenAiClientOptions,
): Promise<OpenAI> {
  const { client } = await getOpenAiClientWithSource(familyId, options);
  return client;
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
