import "server-only";

import type { AuditEvent } from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type { AuditRepository } from "@/lib/repositories/ports";

/** Static (in-memory) append-only audit adapter. */
export function createStaticAuditRepository(): AuditRepository {
  return {
    async append(event): Promise<void> {
      getStore().auditEvents.unshift(event);
    },

    async list(appointmentId?): Promise<AuditEvent[]> {
      const events = getStore().auditEvents;
      return appointmentId
        ? events.filter((event) => event.appointmentId === appointmentId)
        : [...events];
    },
  };
}
