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
      console.info(`[notification:email] ${message.template} -> ${message.recipient}`);
    }
    return { status: "sent" };
  }
}
