import type { NotificationChannel } from "@/lib/notifications/channel";
import type {
  NotificationDelivery,
  NotificationMessage,
} from "@/lib/notifications/types";

/** Strategy: in-app channel. The record is persisted by the dispatcher. */
export class InAppChannel implements NotificationChannel {
  readonly id = "in_app" as const;

  async send(_message: NotificationMessage): Promise<NotificationDelivery> {
    return { status: "sent" };
  }
}
