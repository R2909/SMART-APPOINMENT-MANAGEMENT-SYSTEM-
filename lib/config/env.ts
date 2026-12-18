import "server-only";

import { z } from "zod";

/**
 * Server-side environment configuration.
 *
 * This module is server-only: never import it from a Client Component. Values
 * are parsed once at module load so a misconfigured deployment fails fast with
 * a readable message instead of surfacing `undefined` deep inside a service.
 *
 * `NODE_ENV` is read from the process (Next.js sets it), everything else falls
 * back to sensible local-demo defaults.
 */

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().trim().optional());

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  DATA_SOURCE: z.preprocess(
    emptyToUndefined,
    z.enum(["static", "supabase"]).default("static"),
  ),
  /**
   * Explicit, loud opt-in to serve the process-local demo store in production.
   * Anything written there is lost on cold start — see the guard below.
   */
  ALLOW_STATIC_DEMO: z.preprocess(
    emptyToUndefined,
    z.enum(["true", "false"]).optional(),
  ),
  AUTH_SECRET: optionalString,
  /**
   * Shared secret for the scheduled pending-expiry sweep
   * (`app/api/cron/expire-pending`). Vercel Cron sends
   * `Authorization: Bearer $CRON_SECRET` when this is set on the project; the
   * route returns 503 without it. Optional so builds and local demos boot.
   */
  CRON_SECRET: optionalString,
  CLINIC_TIMEZONE: z.string().trim().min(1).default("Asia/Riyadh"),
  SECONDARY_TIMEZONE: z.string().trim().min(1).default("Europe/Istanbul"),
  CANCELLATION_CUTOFF_HOURS: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(24),
  LEAD_TIME_HOURS: z.coerce.number().int().nonnegative().default(2),
  NEXT_PUBLIC_APP_URL: z
    .string()
    .trim()
    .min(1)
    .default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: optionalString,
  /**
   * Canonical public browser key (Supabase's newer "publishable" key). Safe
   * to expose; Row Level Security protects the data.
   */
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalString,
  /**
   * Legacy public browser key ("anon" key), kept as a compatibility alias for
   * existing deployments. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` takes
   * precedence when both are set.
   */
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  SUPABASE_PROJECT_ID: optionalString,
  DATABASE_URL: optionalString,
  DIRECT_URL: optionalString,
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default("gemini-3.1-flash-lite"),
  ),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}

const parsed = parseEnv();

/**
 * Resolved public Supabase key: publishable key first, legacy anon key as the
 * compatibility fallback.
 */
export const supabasePublicKey =
  parsed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (
  parsed.DATA_SOURCE === "supabase" &&
  (!parsed.NEXT_PUBLIC_SUPABASE_URL || !supabasePublicKey)
) {
  throw new Error(
    "DATA_SOURCE=supabase requires NEXT_PUBLIC_SUPABASE_URL and " +
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (legacy alias: " +
      "NEXT_PUBLIC_SUPABASE_ANON_KEY). Set both variables or switch " +
      "DATA_SOURCE=static.",
  );
}

if (
  parsed.DATA_SOURCE === "supabase" &&
  !parsed.SUPABASE_SERVICE_ROLE_KEY
) {
  throw new Error(
    "DATA_SOURCE=supabase requires SUPABASE_SERVICE_ROLE_KEY for the notification " +
      "outbox and seed scripts. It must stay server-only; never expose it to the browser.",
  );
}

// `next build` evaluates server modules but does not serve requests. Allow a
// secret-less build (useful for public CI / fresh clones); the runtime still
// fails fast below because NEXT_PHASE is unset when the server starts.
const isProductionBuild = process.env.NEXT_PHASE === "phase-production-build";

/** True only when production deliberately opted into the demo store. */
export const allowStaticDemo = parsed.ALLOW_STATIC_DEMO === "true";

// Fail closed: the static store is process-local (lib/store.ts), so serving it
// in production silently drops every appointment on cold start or on any
// second instance. Refuse to boot instead of losing data quietly.
if (
  parsed.NODE_ENV === "production" &&
  parsed.DATA_SOURCE === "static" &&
  !isProductionBuild
) {
  if (!allowStaticDemo) {
    throw new Error(
      "DATA_SOURCE=static is refused in production: the demo store is " +
        "process-local, so appointments are lost on every cold start and any " +
        "request served by another instance. Set DATA_SOURCE=supabase with " +
        "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY " +
        "(legacy alias: NEXT_PUBLIC_SUPABASE_ANON_KEY) and " +
        "SUPABASE_SERVICE_ROLE_KEY. For an intentional throwaway demo " +
        "deployment only, set ALLOW_STATIC_DEMO=true — data written there is " +
        "not durable.",
    );
  }

  // Demo mode is allowed, but it must be visible in the deployment logs.
  console.warn(
    "[env] ALLOW_STATIC_DEMO=true: serving the process-local demo store in " +
      "production. Appointments and the notification outbox are NOT durable " +
      "and are lost on cold start. This is not a supported production mode.",
  );

  const secret = parsed.AUTH_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    secret === "change-me-to-a-long-random-string"
  ) {
    throw new Error(
      "AUTH_SECRET is required in production when DATA_SOURCE=static and must be a " +
        "random value of at least 32 characters. Generate one with `openssl rand -base64 32` " +
        "or switch DATA_SOURCE=supabase.",
    );
  }
}

export const env: Env = parsed;

export const isSupabaseMode = env.DATA_SOURCE === "supabase";
