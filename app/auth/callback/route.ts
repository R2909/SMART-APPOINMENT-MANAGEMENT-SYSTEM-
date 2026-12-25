import { NextResponse } from "next/server";

import { isSupabaseMode } from "@/lib/config/env";
import { safeBaseUrl, safeNext } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

/**
 * Supabase recovery/email callback (#15, hardened #50).
 *
 * Exchanges the one-time `code` for a session, then redirects to a validated
 * relative `next` path (see `safeNext` in `lib/auth/safe-next.ts`).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const base = safeBaseUrl();
  const next = safeNext(url.searchParams.get("next"), base);
  const code = url.searchParams.get("code");

  if (isSupabaseMode && code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(next, base));
      }
    } catch {
      // Fall through to the safe error redirect below.
    }
  }

  const fallback = isSupabaseMode
    ? "/login/reset/confirm?error=expired"
    : "/login";
  return NextResponse.redirect(new URL(fallback, base));
}
