import crypto from "crypto";
import { NextResponse } from "next/server";
import { isSafeHttpUrl } from "@/lib/url";

export { isSafeHttpUrl };
export const MODEL_ID_REGEX = /^[a-zA-Z0-9._:-]{2,100}$/;

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function generateInviteCode(): string {
  return crypto.randomBytes(8).toString("hex").toUpperCase();
}

export function sanitizeErrorMessage(_error: unknown, fallbackMessage: string): string {
  return fallbackMessage;
}

export function apiError(
  message: string,
  status: number,
  extra?: Record<string, unknown>,
): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}
