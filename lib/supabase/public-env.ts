/**
 * Public Supabase connection values, safe for both browser and server bundles.
 *
 * Next.js inlines `NEXT_PUBLIC_*` variables at build time only when they are
 * referenced as direct static property accesses, so keep these expressions
 * literal (do not read them through a helper or bracket notation).
 *
 * `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is canonical; the legacy
 * `NEXT_PUBLIC_SUPABASE_ANON_KEY` is accepted as a fallback alias. Both keys
 * are public by design — Row Level Security protects the data.
 */
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();

const publishableKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ""
).trim();
const legacyAnonKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
).trim();

export const supabasePublicKey = publishableKey || legacyAnonKey;
