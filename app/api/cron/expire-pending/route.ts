import { env } from "@/lib/config/env";
import { isCronAuthorized } from "@/lib/auth/cron";
import { sweepExpiredPendingAppointments } from "@/lib/services/expiry";

/**
 * Pending-hold expiry cron (issue #38).
 *
 * GET /api/cron/expire-pending
 *   Authorization: Bearer $CRON_SECRET   (Vercel Cron sends this automatically
 *                                         when CRON_SECRET is set on the project)
 *   200 { swept: number }
 *   401 { error: "unauthorized" }        missing/wrong bearer
 *   503 { error: "cron_not_configured" } CRON_SECRET unset
 *   503 { error: "sweep_failed" }        RPC/DB failure (never the DB message)
 *
 * Scheduled daily at 00:00 UTC by `vercel.json`; frequent cadence for the 1h
 * reminder window is tracked in #61. `force-dynamic` keeps it out of
 * any static optimisation; `runtime = "nodejs"` is required for node:crypto and
 * the service-role Supabase client.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request): Promise<Response> {
  const secret = env.CRON_SECRET;

  if (!secret) {
    return Response.json(
      { error: "cron_not_configured" },
      { status: 503 },
    );
  }

  if (!isCronAuthorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const swept = await sweepExpiredPendingAppointments();
    return Response.json({ swept });
  } catch (error) {
    // Server-side signal only; the response must not leak DB/SQL details.
    console.error(
      "[cron/expire-pending] sweep failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ error: "sweep_failed" }, { status: 503 });
  }
}
