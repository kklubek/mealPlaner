import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { FamilyRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isCookieSecure } from "@/lib/env";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken,
} from "@/lib/session-token";

export const BCRYPT_COST = 12;

// Precomputed valid bcrypt hash (cost 12) used to equalize login timing when user does not exist
const DUMMY_PASSWORD_HASH =
  "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  familyId: string | null;
  role: FamilyRole | null;
}

export interface FamilySession extends AuthSession {
  familyId: string;
  role: FamilyRole;
}

export interface OwnerSession extends FamilySession {
  role: "OWNER";
}

export class AuthError extends Error {
  public readonly status: 401 | 403;

  constructor(message: string, status: 401 | 403) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(
  password: string,
  passwordHash: string | null | undefined,
): Promise<boolean> {
  const targetHash = passwordHash || DUMMY_PASSWORD_HASH;
  return bcrypt.compare(password, targetHash);
}

export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      familyId: true,
      role: true,
    },
  });

  if (!user) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    familyId: user.familyId,
    role: user.role,
  };
}

export async function requireSession(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("Wymagane zalogowanie.", 401);
  }
  return session;
}

export async function requireFamilySession(): Promise<FamilySession> {
  const session = await requireSession();
  if (!session.familyId || !session.role) {
    throw new AuthError("Musisz najpierw utworzyć Rodzinę lub do niej dołączyć.", 403);
  }
  return {
    ...session,
    familyId: session.familyId,
    role: session.role,
  };
}

export async function requireOwnerSession(): Promise<OwnerSession> {
  const session = await requireFamilySession();
  if (session.role !== "OWNER") {
    throw new AuthError("Ta operacja wymaga uprawnień właściciela Rodziny.", 403);
  }
  return {
    ...session,
    role: "OWNER",
  };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  request: Request,
): void {
  const proto = request.headers.get("x-forwarded-proto");
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isCookieSecure(proto),
  });
}

export function clearSessionCookie(response: NextResponse, request: Request): void {
  const proto = request.headers.get("x-forwarded-proto");
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: isCookieSecure(proto),
  });
}
