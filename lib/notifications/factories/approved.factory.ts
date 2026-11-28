import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { SAFE_TITLE, orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification drafts for an approved appointment. */
export class AppointmentApprovedNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    const common = orderReference(appointment.id);
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.confirmed",
        subject: SAFE_TITLE,
        body: `تم تأكيد موعدك. ${common}`,
      },
      {
        channel: "email",
        recipient: appointment.patientEmail,
        template: "appointment.confirmed",
        subject: SAFE_TITLE,
        body: `تم تأكيد موعدك. ${common}`,
      },
      {
        channel: "sms",
        recipient: appointment.patientPhone,
        template: "appointment.confirmed",
        subject: SAFE_TITLE,
        body: "تم تأكيد موعدك في سكينة. تفاصيل الموعد في حسابك.",
      },
    ];
  }
}
