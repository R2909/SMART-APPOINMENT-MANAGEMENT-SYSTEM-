import type { Appointment } from "@/lib/domain/types";
import {
  createAppointmentEvent,
  type AppointmentEventType,
} from "@/lib/events/appointment-event";

export function makeAppointment(
  overrides: Partial<Appointment> = {},
): Appointment {
  return {
    id: "a-test-0001",
    patientId: "u-patient-1",
    patientName: "مريض اختبار",
    patientEmail: "patient@example.com",
    patientPhone: "0551111111",
    doctorId: "d1",
    serviceId: "s1",
    startAt: "2026-12-01T07:00:00.000Z",
    endAt: "2026-12-01T07:50:00.000Z",
    status: "pending",
    sessionType: "in_person",
    genderPreference: "any",
    version: 1,
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    ...overrides,
  };
}

export function makeEvent(type: AppointmentEventType) {
  return createAppointmentEvent({
    type,
    appointment: makeAppointment(),
    actorId: "u-patient-1",
    actorName: "مريض اختبار",
    occurredAt: "2026-11-28T00:00:00.000Z",
  });
}
