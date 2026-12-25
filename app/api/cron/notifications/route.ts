import { env } from "@/lib/config/env";
import { isCronAuthorized } from "@/lib/auth/cron";
import {
  enqueueDueReminders,
  processNotificationQueue,
} from "@/lib/notifications/worker";

/**
 * Notification outbox worker (#16).
 *
 * GET /api/cron/notifications
 *   Authorization: Bearer $CRON_SECRET
 *   200 { reminders, delivery }
 *   401 { error: "unauthorized" }
 *   503 { error: "cron_not_configured" | "worker_failed" }
 *
 * Bounded per run so a backlog can never exceed the function budget. Safe to
 * call repeatedly: reminders are deduplicated by key and failed deliveries are
 * retried with backoff until attempts are exhausted.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request): Promise<Response> {
  const secret = env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "cron_not_configured" }, { status: 503 });
  }
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const reminders = await enqueueDueReminders();
    const delivery = await processNotificationQueue({ limit: 50 });
    return Response.json({ reminders, delivery });
  } catch (error) {
    console.error(
      "[cron/notifications] worker failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ error: "worker_failed" }, { status: 503 });
  }
}
