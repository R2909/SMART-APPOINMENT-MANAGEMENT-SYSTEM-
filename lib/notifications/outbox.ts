import { randomUUID } from "node:crypto";

import type { NotificationRecord } from "@/lib/domain/types";
import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { getNotificationFactory } from "@/lib/notifications/registry";
import type { NotificationRepository } from "@/lib/repositories/ports";

export const NOTIFICATION_MAX_ATTEMPTS = 5;
export const NOTIFICATION_LOCK_TTL_MS = 10 * 60 * 1000;

/**
 * Durable outbox writer (#16).
 *
 * Replaces inline channel delivery in the request path: every notification
 * draft is persisted as `pending` with a retry budget and delivered later by
 * the bounded worker (`processNotificationQueue`). Notification failures can
 * therefore never roll back or slow down a committed appointment.
 */
export class NotificationOutbox {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async dispatch(event: AppointmentEvent): Promise<NotificationRecord[]> {
    const factory = getNotificationFactory(event.type);
    if (!factory) return [];

    const nowIso = this.now().toISOString();
    const records: NotificationRecord[] = [];
    for (const draft of factory.create(event)) {
      const record: NotificationRecord = {
        id: `n-${randomUUID()}`,
        appointmentId: event.appointment.id,
        ...(event.appointment.patientId
          ? { patientId: event.appointment.patientId }
          : {}),
        channel: draft.channel,
        recipient: draft.recipient,
        template: draft.template,
        status: "pending",
        attempts: 0,
        attemptsRemaining: NOTIFICATION_MAX_ATTEMPTS,
        nextAttemptAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await this.repository.append(record);
      records.push(record);
    }
    return records;
  }
}
