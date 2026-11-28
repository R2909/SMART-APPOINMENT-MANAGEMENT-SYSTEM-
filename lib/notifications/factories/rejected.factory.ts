import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification drafts for a rejected appointment request. */
export class AppointmentRejectedNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    const common = orderReference(appointment.id);
    const subject = "تعذّر تأكيد طلب موعدك";
    const body = `تعذّر تأكيد طلب موعدك. يمكنك اختيار وقت آخر. ${common}`;
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.rejected",
        subject,
        body,
      },
      {
        channel: "email",
        recipient: appointment.patientEmail,
        template: "appointment.rejected",
        subject,
        body,
      },
    ];
  }
}
