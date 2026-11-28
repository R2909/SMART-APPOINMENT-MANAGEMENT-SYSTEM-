import type { AppointmentEventType } from "@/lib/events/appointment-event";
import { AppointmentApprovedNotificationFactory } from "@/lib/notifications/factories/approved.factory";
import { AppointmentCancelledNotificationFactory } from "@/lib/notifications/factories/cancelled.factory";
import { AppointmentCompletedNotificationFactory } from "@/lib/notifications/factories/completed.factory";
import { AppointmentCreatedNotificationFactory } from "@/lib/notifications/factories/created.factory";
import { AppointmentNoShowNotificationFactory } from "@/lib/notifications/factories/no-show.factory";
import { AppointmentRejectedNotificationFactory } from "@/lib/notifications/factories/rejected.factory";
import { AppointmentRescheduledNotificationFactory } from "@/lib/notifications/factories/rescheduled.factory";
import type { NotificationFactory } from "@/lib/notifications/factory";

/**
 * Registry of concrete creators. The observer asks for a factory by event type
 * instead of switching over event names.
 */
const FACTORIES: Record<AppointmentEventType, NotificationFactory> = {
  "appointment.created": new AppointmentCreatedNotificationFactory(),
  "appointment.approved": new AppointmentApprovedNotificationFactory(),
  "appointment.cancelled": new AppointmentCancelledNotificationFactory(),
  "appointment.rescheduled": new AppointmentRescheduledNotificationFactory(),
  "appointment.rejected": new AppointmentRejectedNotificationFactory(),
  "appointment.completed": new AppointmentCompletedNotificationFactory(),
  "appointment.no_show": new AppointmentNoShowNotificationFactory(),
};

export function getNotificationFactory(
  type: AppointmentEventType,
): NotificationFactory | undefined {
  return FACTORIES[type];
}
