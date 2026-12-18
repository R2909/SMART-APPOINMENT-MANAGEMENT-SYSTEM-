import "server-only";

import { createClient } from "@supabase/supabase-js";

import { supabaseUrl } from "@/lib/supabase/public-env";

/**
 * Server-only Supabase client using the service-role key.
 *
 * WARNING: this client bypasses Row Level Security. Use it only in trusted
 * server code (admin workflows, background jobs, privileged server actions).
 * Never import it from a Client Component or expose its key to the browser.
 * The `server-only` import above makes an accidental client import fail at build.
 */
export function createAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
