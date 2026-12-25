import type { NotificationChannel } from "@/lib/notifications/channel";
import type {
  NotificationDelivery,
  NotificationMessage,
} from "@/lib/notifications/types";

/** Strategy: mock SMS channel. No real SMS is sent. */
export class SmsChannel implements NotificationChannel {
  readonly id = "sms" as const;

  async send(message: NotificationMessage): Promise<NotificationDelivery> {
    if (process.env.NODE_ENV !== "test") {
      // #53: never log recipient PII (phone); template + non-PII ids only.
      console.info(
        `[notification:sms] template=${message.template} appointment=${message.appointmentId}`,
      );
    }
    return { status: "sent" };
  }
}
