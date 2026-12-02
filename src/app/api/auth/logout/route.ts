import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST(request: Request): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(response, request);
  return response;
}
