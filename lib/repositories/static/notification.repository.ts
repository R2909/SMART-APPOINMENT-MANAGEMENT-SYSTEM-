import "server-only";

import type { NotificationRecord } from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type { NotificationRepository } from "@/lib/repositories/ports";

function isDue(record: NotificationRecord, nowMs: number): boolean {
  if (!record.nextAttemptAt) return true;
  return Date.parse(record.nextAttemptAt) <= nowMs;
}

/** Static (in-memory) notification outbox adapter. */
export function createStaticNotificationRepository(): NotificationRepository {
  return {
    async append(record): Promise<void> {
      getStore().notifications.unshift(record);
    },

    async list(): Promise<NotificationRecord[]> {
      return [...getStore().notifications];
    },

    async listByPatient(patientId): Promise<NotificationRecord[]> {
      return getStore().notifications.filter(
        (item) => item.patientId === patientId,
      );
    },

    async claimBatch(limit, nowIso, staleLockBeforeIso) {
      const nowMs = Date.parse(nowIso);
      const staleMs = Date.parse(staleLockBeforeIso);
      const claimable = getStore()
        .notifications.filter((record) => {
          if (record.status === "pending") {
            return isDue(record, nowMs);
          }
          if (record.status === "sending" && record.lockedAt) {
            return Date.parse(record.lockedAt) <= staleMs;
          }
          return false;
        })
        .sort(
          (a, b) =>
            Date.parse(a.nextAttemptAt ?? a.createdAt) -
            Date.parse(b.nextAttemptAt ?? b.createdAt),
        )
        .slice(0, Math.max(0, limit));

      for (const record of claimable) {
        record.status = "sending";
        record.lockedAt = nowIso;
        record.attempts = (record.attempts ?? 0) + 1;
        record.updatedAt = nowIso;
      }
      return claimable.map((record) => ({ ...record }));
    },

    async update(id, patch) {
      const record = getStore().notifications.find((item) => item.id === id);
      if (!record) return;
      const entries = Object.entries(patch) as [
        keyof typeof patch,
        unknown,
      ][];
      for (const [key, value] of entries) {
        if (value === undefined) {
          delete (record as unknown as Record<string, unknown>)[key];
        } else {
          (record as unknown as Record<string, unknown>)[key] = value;
        }
      }
      record.updatedAt = patch.updatedAt ?? new Date().toISOString();
    },

    async findByDedupeKey(dedupeKey) {
      return getStore().notifications.find(
        (item) => item.dedupeKey === dedupeKey,
      );
    },
  };
}
