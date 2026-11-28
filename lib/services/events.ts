import "server-only";

import type { Appointment, AuditEvent } from "@/lib/domain/types";
import type { AppointmentEventType } from "@/lib/events";
import {
  publishAppointmentEvent as publishOnBus,
} from "@/lib/events";
import { getAppointmentEventBus, getRepositories } from "@/lib/container";

/**
 * Thin service facade over the Observer composition.
 *
 * Booking code publishes one typed event after a committed mutation; the bus
 * owns the audit and notification side effects. The facade exists so the
 * booking service does not import the composition root directly.
 */
export async function publishAppointmentEvent(input: {
  type: AppointmentEventType;
  appointment: Appointment;
  actorId: string;
  actorName: string;
}): Promise<void> {
  await publishOnBus(getAppointmentEventBus(), input);
}

export async function listAuditEvents(
  appointmentId?: string,
): Promise<AuditEvent[]> {
  return getRepositories().audit.list(appointmentId);
}
