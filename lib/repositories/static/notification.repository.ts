import "server-only";

import type { NotificationRecord } from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type { NotificationRepository } from "@/lib/repositories/ports";

/** Static (in-memory) notification outbox adapter. */
export function createStaticNotificationRepository(): NotificationRepository {
  return {
    async append(record): Promise<void> {
      getStore().notifications.unshift(record);
    },

    async list(): Promise<NotificationRecord[]> {
      return [...getStore().notifications];
    },
  };
}
