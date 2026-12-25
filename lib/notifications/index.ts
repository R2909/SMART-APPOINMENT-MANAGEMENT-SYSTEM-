import { EmailChannel } from "@/lib/notifications/channels/email.channel";
import { InAppChannel } from "@/lib/notifications/channels/in-app.channel";
import { SmsChannel } from "@/lib/notifications/channels/sms.channel";
import { NotificationDispatcher } from "@/lib/notifications/dispatcher";
import type { NotificationRepository } from "@/lib/repositories/ports";

/**
 * Composition of the notification subsystem.
 *
 * This is the only place that knows which concrete channels exist. A real
 * deployment can replace the mock channels here without touching the
 * dispatcher, factories, or the appointment service.
 */
export function createNotificationDispatcher(
  repository: NotificationRepository,
): NotificationDispatcher {
  return new NotificationDispatcher(repository, [
    new EmailChannel(),
    new SmsChannel(),
    new InAppChannel(),
  ]);
}

export type {
  NotificationChannelId,
  NotificationDelivery,
  NotificationDraft,
  NotificationMessage,
} from "@/lib/notifications/types";
export type { NotificationChannel } from "@/lib/notifications/channel";
export { NotificationDispatcher } from "@/lib/notifications/dispatcher";
export { NotificationOutbox } from "@/lib/notifications/outbox";
