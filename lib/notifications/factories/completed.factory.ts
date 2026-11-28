import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification draft for a completed appointment. */
export class AppointmentCompletedNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.completed",
        subject: "شكرًا لحضورك",
        body: `شكرًا لحضورك موعدك. ${orderReference(appointment.id)}`,
      },
    ];
  }
}
