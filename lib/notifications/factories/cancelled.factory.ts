import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { SAFE_TITLE, orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification drafts for a cancelled appointment. */
export class AppointmentCancelledNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    const common = orderReference(appointment.id);
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.cancelled",
        subject: SAFE_TITLE,
        body: `تم إلغاء الموعد. ${common}`,
      },
      {
        channel: "email",
        recipient: appointment.patientEmail,
        template: "appointment.cancelled",
        subject: SAFE_TITLE,
        body: `تم إلغاء الموعد. ${common}`,
      },
    ];
  }
}
