import type { Appointment, AuditEvent } from "@/lib/domain/types";

export type AppointmentEventType = AuditEvent["type"];

/**
 * A domain event published after an appointment mutation has been committed.
 *
 * It deliberately contains the appointment snapshot and the actor, not any
 * persistence or transport detail. Observers decide what to do with it.
 */
export interface AppointmentEvent {
  readonly type: AppointmentEventType;
  readonly appointment: Appointment;
  readonly actorId: string;
  readonly actorName: string;
  readonly summary: string;
  readonly occurredAt: string;
}

export const APPOINTMENT_EVENT_SUMMARIES: Record<
  AppointmentEventType,
  string
> = {
  "appointment.created": "تم إنشاء طلب موعد بانتظار الموافقة.",
  "appointment.approved": "تم تأكيد الموعد بعد المراجعة.",
  "appointment.rejected": "تم رفض طلب الموعد.",
  "appointment.rescheduled": "تمت إعادة جدولة الموعد.",
  "appointment.cancelled": "تم إلغاء الموعد.",
  "appointment.completed": "تم إكمال الموعد.",
  "appointment.no_show": "تم تسجيل عدم حضور الموعد.",
};

export function createAppointmentEvent(input: {
  type: AppointmentEventType;
  appointment: Appointment;
  actorId: string;
  actorName: string;
  occurredAt?: string;
}): AppointmentEvent {
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  return {
    type: input.type,
    appointment: input.appointment,
    actorId: input.actorId,
    actorName: input.actorName,
    summary: APPOINTMENT_EVENT_SUMMARIES[input.type],
    occurredAt,
  };
}
