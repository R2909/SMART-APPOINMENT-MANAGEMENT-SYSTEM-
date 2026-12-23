import { NextResponse } from "next/server";

import { isSupabaseMode } from "@/lib/config/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Supabase recovery/email callback (#15).
 *
 * Exchanges the one-time `code` for a session, then redirects to a safe
 * relative `next` path (defaults to `/login/reset/confirm`). External or
 * protocol-relative targets are rejected to prevent open redirects.
 */
export const dynamic = "force-dynamic";

function safeNext(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return "/login/reset/confirm";
  }
  return value;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");

  if (isSupabaseMode && code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(next, url.origin));
      }
    } catch {
      // Fall through to the safe error redirect below.
    }
  }

  const fallback = isSupabaseMode
    ? "/login/reset/confirm?error=expired"
    : "/login";
  return NextResponse.redirect(new URL(fallback, url.origin));
}
