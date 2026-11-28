import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { NotificationDraft } from "@/lib/notifications/types";

/**
 * Factory Method: abstract creator.
 *
 * Each event family owns the knowledge of which channels and templates it
 * needs. Adding a new event means adding a factory, not editing a central
 * switch statement.
 */
export abstract class NotificationFactory {
  abstract create(event: AppointmentEvent): NotificationDraft[];
}
