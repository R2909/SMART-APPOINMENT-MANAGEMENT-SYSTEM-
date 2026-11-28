import { randomUUID } from "node:crypto";

import type { AuditEvent } from "@/lib/domain/types";
import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { AppointmentObserver } from "@/lib/events/observer";
import type { AuditRepository } from "@/lib/repositories/ports";

/** Observer: writes the append-only audit trail for every appointment event. */
export class AuditObserver implements AppointmentObserver {
  readonly id = "audit";

  constructor(private readonly repository: AuditRepository) {}

  async handle(event: AppointmentEvent): Promise<void> {
    const record: AuditEvent = {
      id: `e-${randomUUID()}`,
      appointmentId: event.appointment.id,
      type: event.type,
      actorId: event.actorId,
      actorName: event.actorName,
      summary: event.summary,
      createdAt: event.occurredAt,
    };
    await this.repository.append(record);
  }
}
