import type { AppointmentEvent } from "@/lib/events/appointment-event";

/**
 * Observer interface.
 *
 * Every side effect of an appointment mutation implements this contract. The
 * subject (event bus) knows only this interface.
 */
export interface AppointmentObserver {
  readonly id: string;
  handle(event: AppointmentEvent): Promise<void>;
}
