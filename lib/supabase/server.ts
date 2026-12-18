import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

import { supabasePublicKey, supabaseUrl } from "@/lib/supabase/public-env";

/**
 * Supabase client for Server Components, Route Handlers and Server Actions.
 * Uses the public URL + publishable/anon key; RLS applies to every query.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    supabaseUrl,
    supabasePublicKey,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (
          cookiesToSet: {
            name: string;
            value: string;
            options: CookieOptions;
          }[],
        ) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // Safe to ignore when middleware refreshes the session.
            // See: https://supabase.com/docs/guides/auth/server-side/nextjs
          }
        },
      },
    },
  );
}
