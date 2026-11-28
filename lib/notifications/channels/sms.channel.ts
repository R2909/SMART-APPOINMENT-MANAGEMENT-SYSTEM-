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
      console.info(`[notification:sms] ${message.template} -> ${message.recipient}`);
    }
    return { status: "sent" };
  }
}
