import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { SAFE_TITLE, orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification drafts for a rescheduled appointment. */
export class AppointmentRescheduledNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    const common = orderReference(appointment.id);
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.rescheduled",
        subject: SAFE_TITLE,
        body: `تم تحديث وقت موعدك. ${common}`,
      },
      {
        channel: "email",
        recipient: appointment.patientEmail,
        template: "appointment.rescheduled",
        subject: SAFE_TITLE,
        body: `تم تحديث وقت موعدك. ${common}`,
      },
    ];
  }
}
