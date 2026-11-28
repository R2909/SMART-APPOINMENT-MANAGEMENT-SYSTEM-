import "server-only";

import { getStore } from "@/lib/store";
import type {
  IdempotencyRecord,
  IdempotencyRepository,
} from "@/lib/repositories/ports";

/** Static (in-memory) idempotency adapter. Keyed by `${actorId}:${key}`. */
export function createStaticIdempotencyRepository(): IdempotencyRepository {
  return {
    async get(actorId, key): Promise<IdempotencyRecord | undefined> {
      return getStore().idempotency[`${actorId}:${key}`];
    },

    async save(actorId, key, record): Promise<void> {
      getStore().idempotency[`${actorId}:${key}`] = record;
    },
  };
}
