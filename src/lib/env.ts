import { z } from "zod";

const databaseUrlSchema = z
  .string({ required_error: "Brak zmiennej DATABASE_URL" })
  .trim()
  .min(1, "Zmienna DATABASE_URL nie może być pusta");

const sessionSecretSchema = z
  .string({ required_error: "Brak zmiennej SESSION_SECRET" })
  .min(32, "Zmienna SESSION_SECRET musi mieć co najmniej 32 znaki");

const encryptionKeySchema = z
  .string()
  .trim()
  .min(32, "Zmienna ENCRYPTION_KEY musi mieć co najmniej 32 znaki");

const modelIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._:-]{2,100}$/, "Nieprawidłowy format ID modelu AI");

let warnedMissingRegistrationCode = false;
let warnedMissingEncryptionKey = false;

export function getDatabaseUrl(): string {
  return databaseUrlSchema.parse(process.env.DATABASE_URL);
}

export function getSessionSecretRaw(): string {
  return sessionSecretSchema.parse(process.env.SESSION_SECRET);
}

export function getSessionSecret(): Uint8Array {
  return new TextEncoder().encode(getSessionSecretRaw());
}

export function getEncryptionKey(): string | null {
  const raw = process.env.ENCRYPTION_KEY?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === "production" && !warnedMissingEncryptionKey) {
      warnedMissingEncryptionKey = true;
      console.warn(
        "[Security] ENCRYPTION_KEY nie jest ustawione — szyfrowanie kluczy OpenAI Rodzin używa klucza pochodnego z SESSION_SECRET (HKDF). Zaleca się ustawienie osobnego ENCRYPTION_KEY (min. 32 znaki).",
      );
    }
    return null;
  }
  return encryptionKeySchema.parse(raw);
}

export function getServerOpenAiApiKey(): string | null {
  const raw = process.env.OPENAI_API_KEY?.trim();
  return raw ? raw : null;
}

export function hasServerOpenAiApiKey(): boolean {
  return getServerOpenAiApiKey() !== null;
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
