import assert from "node:assert/strict";
import test from "node:test";
import {
  CryptoError,
  OPENAI_API_KEY_REGEX,
  decryptFamilyOpenAiKey,
  encryptFamilyOpenAiKey,
  extractOpenAiKeyLast4,
  type CryptoKeyMaterial,
} from "./crypto.ts";

const SESSION_SECRET = "super-secret-session-key-at-least-32-chars-long";
const ENCRYPTION_KEY = "dedicated-aes-encryption-key-at-least-32-chars";

const MATERIAL_WITH_ENC: CryptoKeyMaterial = {
  encryptionKey: ENCRYPTION_KEY,
  sessionSecret: SESSION_SECRET,
};

const MATERIAL_FALLBACK: CryptoKeyMaterial = {
  encryptionKey: null,
  sessionSecret: SESSION_SECRET,
};

test("encryptFamilyOpenAiKey + decryptFamilyOpenAiKey wykonuje round-trip z ENCRYPTION_KEY (v1:enc)", () => {
  const sampleKey = "sk-proj-abc1234567890XYZ_token_value";
  const envelope = encryptFamilyOpenAiKey(sampleKey, "fam_123", MATERIAL_WITH_ENC);

  assert.ok(envelope.startsWith("v1:enc:"));
  assert.equal(envelope.includes(sampleKey), false);

  const decrypted = decryptFamilyOpenAiKey(envelope, "fam_123", MATERIAL_WITH_ENC);
  assert.equal(decrypted, sampleKey);
});

test("encryptFamilyOpenAiKey + decryptFamilyOpenAiKey obsługuje fallback SESSION_SECRET (v1:ses) i zachowuje zgodność wsteczną po dodaniu ENCRYPTION_KEY", () => {
  const sampleKey = "sk-proj-fallback1234567890ABCDEF";
  const envelope = encryptFamilyOpenAiKey(sampleKey, "fam_abc", MATERIAL_FALLBACK);

  assert.ok(envelope.startsWith("v1:ses:"));

  // Can decrypt both before and after ENCRYPTION_KEY is later configured
  assert.equal(decryptFamilyOpenAiKey(envelope, "fam_abc", MATERIAL_FALLBACK), sampleKey);
  assert.equal(decryptFamilyOpenAiKey(envelope, "fam_abc", MATERIAL_WITH_ENC), sampleKey);
});

test("szyfrowanie tego samego klucza generuje różne losowe IV", () => {
  const sampleKey = "sk-proj-samekey1234567890ABCDEF";
  const first = encryptFamilyOpenAiKey(sampleKey, "fam_123", MATERIAL_WITH_ENC);
  const second = encryptFamilyOpenAiKey(sampleKey, "fam_123", MATERIAL_WITH_ENC);

  assert.notEqual(first, second);
  assert.equal(decryptFamilyOpenAiKey(first, "fam_123", MATERIAL_WITH_ENC), sampleKey);
  assert.equal(decryptFamilyOpenAiKey(second, "fam_123", MATERIAL_WITH_ENC), sampleKey);
});

test("wiązanie AAD z familyId uniemożliwia odszyfrowanie klucza w kontekście innej Rodziny", () => {
  const sampleKey = "sk-proj-crossfamily1234567890XYZ";
  const envelope = encryptFamilyOpenAiKey(sampleKey, "fam_owner_1", MATERIAL_WITH_ENC);

  assert.throws(
    () => decryptFamilyOpenAiKey(envelope, "fam_attacker_2", MATERIAL_WITH_ENC),
    CryptoError,
  );
});

test("odrzuca zmodyfikowany szyfrogram, authTag, uszkodzony format oraz brak ENCRYPTION_KEY dla v1:enc", () => {
  const sampleKey = "sk-proj-tampertest1234567890XYZ";
  const envelope = encryptFamilyOpenAiKey(sampleKey, "fam_1", MATERIAL_WITH_ENC);
  const [version, source, iv, tag, ct] = envelope.split(":");
  assert.ok(version && source && iv && tag && ct);

  // Tampered ciphertext
  const tamperedCt = `${version}:${source}:${iv}:${tag}:${ct.slice(0, -2)}AA`;
  assert.throws(
    () => decryptFamilyOpenAiKey(tamperedCt, "fam_1", MATERIAL_WITH_ENC),
    CryptoError,
  );

  // Tampered authTag
  const tamperedTag = `${version}:${source}:${iv}:${tag.slice(0, -2)}AA:${ct}`;
  assert.throws(
    () => decryptFamilyOpenAiKey(tamperedTag, "fam_1", MATERIAL_WITH_ENC),
    CryptoError,
  );

  // Malformed envelopes
  assert.throws(
    () => decryptFamilyOpenAiKey("invalid-envelope", "fam_1", MATERIAL_WITH_ENC),
    CryptoError,
  );
  assert.throws(
    () => decryptFamilyOpenAiKey("v2:enc:a:b:c", "fam_1", MATERIAL_WITH_ENC),
    CryptoError,
  );

  // Missing ENCRYPTION_KEY when decrypting v1:enc
  assert.throws(
    () => decryptFamilyOpenAiKey(envelope, "fam_1", MATERIAL_FALLBACK),
    CryptoError,
  );
});

test("extractOpenAiKeyLast4 oraz OPENAI_API_KEY_REGEX poprawnie walidują format klucza", () => {
  assert.equal(extractOpenAiKeyLast4("  sk-proj-1234567890abcdefWXYZ  "), "WXYZ");

  assert.equal(OPENAI_API_KEY_REGEX.test("sk-proj-abc1234567890XYZ_99"), true);
  assert.equal(OPENAI_API_KEY_REGEX.test("sk-svcacct-abc1234567890.def_12"), true);

  assert.equal(OPENAI_API_KEY_REGEX.test(""), false);
  assert.equal(OPENAI_API_KEY_REGEX.test("invalid-key-123456789012345"), false);
  assert.equal(OPENAI_API_KEY_REGEX.test("sk-short"), false);
  assert.equal(OPENAI_API_KEY_REGEX.test("sk-proj-contains space 123456"), false);
});
