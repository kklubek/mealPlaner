import crypto from "node:crypto";

export class CryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CryptoError";
  }
}

export const OPENAI_API_KEY_REGEX = /^sk-[A-Za-z0-9._-]{16,250}$/;

export interface CryptoKeyMaterial {
  encryptionKey: string | null;
  sessionSecret: string;
}

type KeySource = "enc" | "ses";

const ENVELOPE_VERSION = "v1";
const HKDF_SALT = Buffer.from("planer-posilkow-aes-256-gcm-salt-v1", "utf8");
const HKDF_INFO_ENC = Buffer.from("planer-posilkow:family-openai-api-key:enc:v1", "utf8");
const HKDF_INFO_SES = Buffer.from(
  "planer-posilkow:family-openai-api-key:ses-fallback:v1",
  "utf8",
);
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;

function buildAad(familyId: string): Buffer {
  return Buffer.from(`family:${familyId}:openai-api-key`, "utf8");
}

function deriveAesKey(source: KeySource, keyMaterial: CryptoKeyMaterial): Buffer {
  const rawSecret =
    source === "enc" ? keyMaterial.encryptionKey?.trim() : keyMaterial.sessionSecret;

  if (!rawSecret) {
    throw new CryptoError(
      source === "enc"
        ? "Brak zmiennej ENCRYPTION_KEY wymaganej do odszyfrowania zapisanego klucza OpenAI Rodziny."
        : "Brak zmiennej SESSION_SECRET wymaganej do odszyfrowania klucza OpenAI Rodziny.",
    );
  }

  const info = source === "enc" ? HKDF_INFO_ENC : HKDF_INFO_SES;
  const derived = crypto.hkdfSync(
    "sha256",
    Buffer.from(rawSecret, "utf8"),
    HKDF_SALT,
    info,
    32,
  );
  return Buffer.from(derived);
}

/**
 * Encrypts a per-family OpenAI API key using AES-256-GCM with HKDF-derived key
 * and AAD bound to the owning familyId.
 */
export function encryptFamilyOpenAiKey(
  plaintext: string,
  familyId: string,
  keyMaterial: CryptoKeyMaterial,
): string {
  const trimmedPlaintext = plaintext.trim();
  const trimmedFamilyId = familyId.trim();

  if (!trimmedPlaintext) {
    throw new CryptoError("Klucz API OpenAI nie może być pusty.");
  }
  if (!trimmedFamilyId) {
    throw new CryptoError("Identyfikator Rodziny jest wymagany do szyfrowania klucza.");
  }

  const source: KeySource = keyMaterial.encryptionKey?.trim() ? "enc" : "ses";
  const aesKey = deriveAesKey(source, keyMaterial);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);

  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  cipher.setAAD(buildAad(trimmedFamilyId));

  const ciphertext = Buffer.concat([
    cipher.update(trimmedPlaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENVELOPE_VERSION,
    source,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

/**
 * Decrypts a stored per-family OpenAI API key envelope and verifies integrity and familyId AAD.
 */
export function decryptFamilyOpenAiKey(
  envelope: string,
  familyId: string,
  keyMaterial: CryptoKeyMaterial,
): string {
  const trimmedEnvelope = envelope.trim();
  const trimmedFamilyId = familyId.trim();

  if (!trimmedEnvelope || !trimmedFamilyId) {
    throw new CryptoError("Nieprawidłowe dane do odszyfrowania klucza API OpenAI.");
  }

  const parts = trimmedEnvelope.split(":");
  if (parts.length !== 5) {
    throw new CryptoError("Nieprawidłowy format zaszyfrowanego klucza API OpenAI.");
  }

  const [version, rawSource, ivB64, tagB64, ctB64] = parts;
  if (
    version !== ENVELOPE_VERSION ||
    (rawSource !== "enc" && rawSource !== "ses") ||
    !ivB64 ||
    !tagB64 ||
    !ctB64
  ) {
    throw new CryptoError("Nieobsługiwana wersja lub źródło zaszyfrowanego klucza API.");
  }

  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(ctB64, "base64url");

  if (
    iv.length !== IV_LENGTH_BYTES ||
    authTag.length !== AUTH_TAG_LENGTH_BYTES ||
    ciphertext.length === 0
  ) {
    throw new CryptoError("Uszkodzona struktura zaszyfrowanego klucza API OpenAI.");
  }

  const aesKey = deriveAesKey(rawSource, keyMaterial);

  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", aesKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAAD(buildAad(trimmedFamilyId));
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");

    if (!plaintext) {
      throw new CryptoError("Odszyfrowany klucz API OpenAI jest pusty.");
    }
    return plaintext;
  } catch (error) {
    if (error instanceof CryptoError) {
      throw error;
    }
    throw new CryptoError(
      "Nie udało się odszyfrować klucza API OpenAI Rodziny (błędny klucz szyfrowania lub naruszona integralność danych).",
    );
  }
}

export function extractOpenAiKeyLast4(apiKey: string): string {
  return apiKey.trim().slice(-4);
}
