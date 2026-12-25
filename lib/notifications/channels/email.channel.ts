import type { NotificationChannel } from "@/lib/notifications/channel";
import type {
  NotificationDelivery,
  NotificationMessage,
} from "@/lib/notifications/types";

/**
 * Strategy: mock email channel.
 *
 * It intentionally performs no network I/O. A real provider adapter can replace
 * this class without changing the dispatcher or the factories.
 */
export class EmailChannel implements NotificationChannel {
  readonly id = "email" as const;

  async send(message: NotificationMessage): Promise<NotificationDelivery> {
    if (process.env.NODE_ENV !== "test") {
      // #53: never log recipient PII (email/phone); template + non-PII ids only.
      console.info(
        `[notification:email] template=${message.template} appointment=${message.appointmentId}`,
      );
    }
    return { status: "sent" };
  }
}
