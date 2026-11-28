import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { AppointmentObserver } from "@/lib/events/observer";
import type { NotificationDispatcher } from "@/lib/notifications/dispatcher";

/** Observer: turns an appointment event into notifications. */
export class NotificationObserver implements AppointmentObserver {
  readonly id = "notification";

  constructor(private readonly dispatcher: NotificationDispatcher) {}

  async handle(event: AppointmentEvent): Promise<void> {
    await this.dispatcher.dispatch(event);
  }
}
