import "server-only";

import { randomUUID } from "node:crypto";

import { getRepositories } from "@/lib/container";
import type { NotificationRecord } from "@/lib/domain/types";
import type { NotificationChannel } from "@/lib/notifications/channel";
import { EmailChannel } from "@/lib/notifications/channels/email.channel";
import { InAppChannel } from "@/lib/notifications/channels/in-app.channel";
import { SmsChannel } from "@/lib/notifications/channels/sms.channel";
import {
  NOTIFICATION_LOCK_TTL_MS,
  NOTIFICATION_MAX_ATTEMPTS,
} from "@/lib/notifications/outbox";
import { orderReference } from "@/lib/notifications/messages";

/**
 * Durable outbox worker (#16).
 *
 * - `processNotificationQueue` claims due rows, sends them through the
 *   injected channels, and records exponential backoff/terminal failure.
 * - `enqueueDueReminders` enqueues at most one 24h and one 1h reminder per
 *   confirmed appointment, respecting the patient's reminder opt-out.
 *
 * Templates never include the visit reason or any clinical detail.
 */

export const REMINDER_24H_TEMPLATE = "appointment.reminder.24h";
export const REMINDER_1H_TEMPLATE = "appointment.reminder.1h";

export function defaultNotificationChannels(): NotificationChannel[] {
  return [new EmailChannel(), new SmsChannel(), new InAppChannel()];
}

/** Exponential backoff after the attempt that just failed: 1m, 2m, 4m, 8m… */
export function backoffDelayMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** (safeAttempt - 1));
}

export interface RenderedNotification {
  subject: string;
  body: string;
}

/** Safe, non-clinical template renderer used by the worker. */
export function renderNotificationTemplate(
  template: string,
  appointmentId: string,
): RenderedNotification {
  const ref = orderReference(appointmentId);
  switch (template) {
    case "appointment.pending":
      return { subject: "تم استلام طلب موعدك", body: `طلب موعدك قيد المراجعة. ${ref}` };
    case "appointment.confirmed":
      return { subject: "تحديث على موعدك", body: `تم تأكيد موعدك. ${ref}` };
    case "appointment.cancelled":
      return { subject: "تحديث على موعدك", body: `تم إلغاء الموعد. ${ref}` };
    case "appointment.rejected":
      return {
        subject: "تعذّر تأكيد طلب موعدك",
        body: `تعذّر تأكيد طلب موعدك. يمكنك اختيار وقت آخر. ${ref}`,
      };
    case "appointment.rescheduled":
      return { subject: "تحديث على موعدك", body: `تم تحديث وقت موعدك. ${ref}` };
    case "appointment.completed":
      return { subject: "شكرًا لحضورك", body: `شكرًا لحضورك موعدك. ${ref}` };
    case "appointment.no_show":
      return { subject: "سجّلنا عدم حضورك", body: `سجّلنا عدم حضورك لموعدك. ${ref}` };
    case REMINDER_24H_TEMPLATE:
    case REMINDER_1H_TEMPLATE:
    case "appointment.reminder":
      return { subject: "تذكير بموعدك", body: `لديك موعد قادم في سكينة. ${ref}` };
    default:
      return { subject: "تحديث على موعدك", body: ref };
  }
}

export interface ProcessQueueOptions {
  limit?: number;
  now?: Date;
  channels?: NotificationChannel[];
}

export interface ProcessQueueResult {
  processed: number;
  sent: number;
  retried: number;
  failed: number;
}

export async function processNotificationQueue(
  options: ProcessQueueOptions = {},
): Promise<ProcessQueueResult> {
  const repository = getRepositories().notifications;
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const staleBeforeIso = new Date(
    now.getTime() - NOTIFICATION_LOCK_TTL_MS,
  ).toISOString();
  const channels = new Map(
    (options.channels ?? defaultNotificationChannels()).map((channel) => [
      channel.id,
      channel,
    ]),
  );

  const batch = await repository.claimBatch(
    Math.max(0, options.limit ?? 25),
    nowIso,
    staleBeforeIso,
  );

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const record of batch) {
    const channel = channels.get(record.channel);
    const rendered = renderNotificationTemplate(
      record.template,
      record.appointmentId,
    );
    let delivered = false;
    let errorMessage: string | undefined;

    if (!channel) {
      errorMessage = `No channel registered for ${record.channel}`;
    } else {
      try {
        const result = await channel.send({
          appointmentId: record.appointmentId,
          channel: record.channel,
          recipient: record.recipient,
          template: record.template,
          subject: rendered.subject,
          body: rendered.body,
        });
        delivered = result.status === "sent";
        if (!delivered) errorMessage = result.error ?? "delivery_failed";
      } catch (error) {
        errorMessage = error instanceof Error ? error.message : "unknown error";
      }
    }

    const attempts = record.attempts ?? 1;
    if (delivered) {
      sent += 1;
      await repository.update(record.id, {
        status: "sent",
        error: undefined,
        lockedAt: undefined,
        nextAttemptAt: undefined,
        updatedAt: nowIso,
      });
      continue;
    }

    const remaining = Math.max(
      0,
      (record.attemptsRemaining ?? NOTIFICATION_MAX_ATTEMPTS) - 1,
    );
    if (remaining <= 0) {
      failed += 1;
      await repository.update(record.id, {
        status: "failed",
        error: errorMessage ?? "delivery_failed",
        attemptsRemaining: 0,
        lockedAt: undefined,
        nextAttemptAt: undefined,
        updatedAt: nowIso,
      });
    } else {
      retried += 1;
      await repository.update(record.id, {
        status: "pending",
        error: errorMessage ?? "delivery_failed",
        attemptsRemaining: remaining,
        lockedAt: undefined,
        nextAttemptAt: new Date(now.getTime() + backoffDelayMs(attempts)).toISOString(),
        updatedAt: nowIso,
      });
    }
  }

  return { processed: batch.length, sent, retried, failed };
}

export interface ReminderRunResult {
  enqueued: number;
  skippedOptOut: number;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Enqueues due reminders: the 24h window applies between 24h and 1h before the
 * appointment, the 1h window applies inside the last hour. At most one row per
 * appointment/window thanks to `dedupeKey`.
 */
export async function enqueueDueReminders(
  options: { now?: Date } = {},
): Promise<ReminderRunResult> {
  const repos = getRepositories();
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const appointments = await repos.appointments.listAllForWorker();
  let enqueued = 0;
  let skippedOptOut = 0;

  for (const appointment of appointments) {
    if (appointment.status !== "confirmed") continue;
    const msUntil = Date.parse(appointment.startAt) - now.getTime();
    if (!Number.isFinite(msUntil) || msUntil <= 0) continue;

    let window: { key: string; template: string } | undefined;
    if (msUntil <= HOUR_MS) {
      window = { key: "reminder1", template: REMINDER_1H_TEMPLATE };
    } else if (msUntil <= 24 * HOUR_MS) {
      window = { key: "reminder24", template: REMINDER_24H_TEMPLATE };
    }
    if (!window) continue;

    const dedupeKey = `${window.key}:${appointment.id}`;
    if (await repos.notifications.findByDedupeKey(dedupeKey)) continue;

    if (appointment.patientId) {
      const patient = await repos.users.findByIdForWorker(appointment.patientId);
      if (patient?.reminderOptOut) {
        skippedOptOut += 1;
        continue;
      }
    }

    const record: NotificationRecord = {
      id: `n-${randomUUID()}`,
      appointmentId: appointment.id,
      ...(appointment.patientId ? { patientId: appointment.patientId } : {}),
      channel: "in_app",
      recipient: appointment.patientId || appointment.patientEmail || "patient",
      template: window.template,
      status: "pending",
      attempts: 0,
      attemptsRemaining: NOTIFICATION_MAX_ATTEMPTS,
      nextAttemptAt: nowIso,
      dedupeKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await repos.notifications.append(record);
    enqueued += 1;
  }

  return { enqueued, skippedOptOut };
}
