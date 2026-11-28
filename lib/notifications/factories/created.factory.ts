import type { AppointmentEvent } from "@/lib/events/appointment-event";
import { NotificationFactory } from "@/lib/notifications/factory";
import { orderReference } from "@/lib/notifications/messages";
import type { NotificationDraft } from "@/lib/notifications/types";

/** Factory Method: notification drafts for a newly created appointment. */
export class AppointmentCreatedNotificationFactory extends NotificationFactory {
  create(event: AppointmentEvent): NotificationDraft[] {
    const appointment = event.appointment;
    const common = orderReference(appointment.id);
    const body = `طلب موعدك قيد المراجعة. ${common}`;
    return [
      {
        channel: "in_app",
        recipient: appointment.patientId,
        template: "appointment.pending",
        subject: "تم استلام طلب موعدك",
        body,
      },
      {
        channel: "email",
        recipient: appointment.patientEmail,
        template: "appointment.pending",
        subject: "تم استلام طلب موعدك",
        body,
      },
    ];
  }
}
