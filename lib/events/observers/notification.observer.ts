import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { AppointmentObserver } from "@/lib/events/observer";

/** Structural contract shared by the outbox and the channel dispatcher. */
export interface NotificationDispatch {
  dispatch(event: AppointmentEvent): Promise<unknown>;
}

/** Observer: turns an appointment event into durable outbox notifications. */
export class NotificationObserver implements AppointmentObserver {
  readonly id = "notification";

  constructor(private readonly dispatcher: NotificationDispatch) {}

  async handle(event: AppointmentEvent): Promise<void> {
    await this.dispatcher.dispatch(event);
  }
}
