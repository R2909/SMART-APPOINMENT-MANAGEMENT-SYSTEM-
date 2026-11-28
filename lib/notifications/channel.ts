import type {
  NotificationChannelId,
  NotificationDelivery,
  NotificationMessage,
} from "@/lib/notifications/types";

/**
 * Strategy interface for delivery channels.
 *
 * The dispatcher depends on this interface, never on a concrete channel. Real
 * providers (Resend, Twilio, ...) can replace the mocks without touching the
 * notification factories or the appointment service.
 */
export interface NotificationChannel {
  readonly id: NotificationChannelId;
  send(message: NotificationMessage): Promise<NotificationDelivery>;
}
