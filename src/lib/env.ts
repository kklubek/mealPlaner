import { z } from "zod";

const databaseUrlSchema = z
  .string({ required_error: "Brak zmiennej DATABASE_URL" })
  .trim()
  .min(1, "Zmienna DATABASE_URL nie może być pusta");

const sessionSecretSchema = z
  .string({ required_error: "Brak zmiennej SESSION_SECRET" })
  .min(32, "Zmienna SESSION_SECRET musi mieć co najmniej 32 znaki");

const openAiApiKeySchema = z
  .string({ required_error: "Brak zmiennej OPENAI_API_KEY" })
  .trim()
  .min(1, "Zmienna OPENAI_API_KEY nie może być pusta");

const modelIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._:-]{2,100}$/, "Nieprawidłowy format ID modelu AI");

let warnedMissingRegistrationCode = false;

export function getDatabaseUrl(): string {
  return databaseUrlSchema.parse(process.env.DATABASE_URL);
}

export function getSessionSecret(): Uint8Array {
  const secret = sessionSecretSchema.parse(process.env.SESSION_SECRET);
  return new TextEncoder().encode(secret);
}

export function getOpenAiApiKey(): string {
  return openAiApiKeySchema.parse(process.env.OPENAI_API_KEY);
}

export function getDefaultOpenAiModel(): string | null {
  const raw = process.env.OPENAI_DEFAULT_MODEL?.trim();
  if (!raw) {
    return null;
  }
  return modelIdSchema.parse(raw);
}

export function getRegistrationAccessCode(): string | null {
  const raw = process.env.REGISTRATION_ACCESS_CODE?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === "production" && !warnedMissingRegistrationCode) {
      warnedMissingRegistrationCode = true;
      console.warn(
        "[Security] REGISTRATION_ACCESS_CODE nie jest ustawione w trybie produkcyjnym — rejestracja nowych rodzin jest otwarta.",
      );
    }
    return null;
  }
  return raw;
}

export function isRegistrationAccessCodeRequired(): boolean {
  return getRegistrationAccessCode() !== null;
}

export function isCookieSecure(requestProto?: string | null): boolean {
  if (process.env.COOKIE_SECURE === "false") {
    return false;
  }
  if (requestProto === "https") {
    return true;
  }
  return process.env.NODE_ENV === "production";
}
