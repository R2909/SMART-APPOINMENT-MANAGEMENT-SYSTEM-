import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification draft for a no-show record. */
export class AppointmentNoShowNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.no_show",
        subject: "سجّلنا عدم حضورك",
        body: `سجّلنا عدم حضورك لموعدك. ${orderReference(appointment.id)}`,
      },
    ];
  }
}
