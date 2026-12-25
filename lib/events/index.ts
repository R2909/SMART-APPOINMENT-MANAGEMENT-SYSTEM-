import { AppointmentEventBus } from "@/lib/events/bus";
import {
  createAppointmentEvent,
  type AppointmentEvent,
  type AppointmentEventType,
} from "@/lib/events/appointment-event";
import { AuditObserver } from "@/lib/events/observers/audit.observer";
import { NotificationObserver } from "@/lib/events/observers/notification.observer";
import { NotificationOutbox } from "@/lib/notifications/outbox";
import type {
  AuditRepository,
  NotificationRepository,
} from "@/lib/repositories/ports";
import type { Appointment } from "@/lib/domain/types";

export interface AppointmentEventDependencies {
  audit: AuditRepository;
  notifications: NotificationRepository;
  /**
   * Static mode writes the audit trail through `AuditObserver`. In Supabase
   * mode the RPC writes `appointment_events` inside the same transaction, so
   * the observer is omitted to avoid a duplicate row.
   */
  includeAudit?: boolean;
}

/**
 * Composition root for the Observer pattern.
 *
 * The booking service receives the resulting bus; it never constructs
 * observers itself and never knows that notifications exist.
 */
export function createAppointmentEventBus(
  dependencies: AppointmentEventDependencies,
): AppointmentEventBus {
  // Durable outbox (#16): the request path only persists `pending` rows; the
  // bounded worker delivers them later with retries/backoff.
  const outbox = new NotificationOutbox(dependencies.notifications);
  const bus = new AppointmentEventBus();
  if (dependencies.includeAudit !== false) {
    bus.subscribe(new AuditObserver(dependencies.audit));
  }
  bus.subscribe(new NotificationObserver(outbox));
  return bus;
}

export async function publishAppointmentEvent(
  bus: AppointmentEventBus,
  input: {
    type: AppointmentEventType;
    appointment: Appointment;
    actorId: string;
    actorName: string;
  },
): Promise<AppointmentEvent> {
  const event = createAppointmentEvent(input);
  await bus.publish(event);
  return event;
}

export { AppointmentEventBus } from "@/lib/events/bus";
export { createAppointmentEvent } from "@/lib/events/appointment-event";
export type {
  AppointmentEvent,
  AppointmentEventType,
} from "@/lib/events/appointment-event";
export type { AppointmentObserver } from "@/lib/events/observer";
