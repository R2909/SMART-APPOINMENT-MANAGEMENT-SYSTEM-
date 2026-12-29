import type {
  Appointment,
  AuditEvent,
  AvailabilityException,
  AvailabilityRule,
  Department,
  Doctor,
  DoctorGender,
  NotificationRecord,
  Service,
  SessionType,
  UserAccount,
} from "@/lib/domain/types";

/** Shape of a PostgREST row. Keep this file free of Supabase imports. */
export type Row = Record<string, unknown>;

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function number(value: unknown, fallback = 0): number {
  return typeof value === "number" ? value : fallback;
}

function boolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** PostgreSQL `time` values arrive as `HH:MM:SS`; the domain uses `HH:MM`. */
export function hhmm(value: unknown): string {
  const raw = text(value);
  return /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : raw;
}

function iso(value: unknown): string {
  return text(value);
}

export function toDepartment(row: Row): Department {
  return {
    id: text(row.id),
    name: text(row.name),
    description: text(row.description),
  };
}

export function toDoctor(row: Row): Doctor {
  return {
    id: text(row.id),
    name: text(row.name),
    title: text(row.title),
    departmentId: text(row.department_id),
    bio: text(row.bio),
    image: text(row.image, "/images/doctor-1.jpg"),
    languages: Array.isArray(row.languages)
      ? (row.languages as string[])
      : [],
    sessionTypes: Array.isArray(row.session_types)
      ? (row.session_types as SessionType[])
      : [],
    gender: text(row.gender, "female") as DoctorGender,
    yearsExperience: number(row.years_experience),
    isActive: boolean(row.is_active, true),
  };
}

export function toService(row: Row): Service {
  return {
    id: text(row.id),
    name: text(row.name),
    description: text(row.description),
    durationMin: number(row.duration_min),
    isActive: boolean(row.is_active, true),
  };
}

export function toRule(row: Row): AvailabilityRule {
  return {
    doctorId: text(row.doctor_id),
    weekday: number(row.weekday),
    startTime: hhmm(row.start_time),
    endTime: hhmm(row.end_time),
    slotMinutes: number(row.slot_minutes, 30),
    bufferMinutes: number(row.buffer_minutes),
  };
}

export function toException(row: Row): AvailabilityException {
  return {
    id: text(row.id),
    doctorId: text(row.doctor_id),
    date: text(row.date),
    kind: text(row.kind, "block") as "block" | "extra",
    ...(row.start_time ? { startTime: hhmm(row.start_time) } : {}),
    ...(row.end_time ? { endTime: hhmm(row.end_time) } : {}),
    isClosed: boolean(row.is_closed),
    ...(row.reason ? { reason: text(row.reason) } : {}),
    ...(row.note ? { note: text(row.note) } : {}),
  };
}

export function toAppointment(row: Row): Appointment {
  return {
    id: text(row.id),
    patientId: text(row.patient_id),
    patientName: text(row.patient_name),
    patientEmail: text(row.patient_email),
    patientPhone: text(row.patient_phone),
    doctorId: text(row.doctor_id),
    serviceId: text(row.service_id),
    startAt: iso(row.start_at),
    endAt: iso(row.end_at),
    status: text(row.status, "pending") as Appointment["status"],
    sessionType: text(row.session_type, "in_person") as Appointment["sessionType"],
    genderPreference: text(
      row.gender_preference,
      "any",
    ) as Appointment["genderPreference"],
    ...(row.reason ? { reason: text(row.reason) } : {}),
    ...(row.idempotency_key
      ? { idempotencyKey: text(row.idempotency_key) }
      : {}),
    ...(row.expires_at ? { expiresAt: iso(row.expires_at) } : {}),
    ...(row.expired_at ? { expiredAt: iso(row.expired_at) } : {}),
    version: number(row.version, 1),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    ...(row.cancelled_by ? { cancelledBy: text(row.cancelled_by) } : {}),
    ...(row.cancellation_reason
      ? { cancellationReason: text(row.cancellation_reason) }
      : {}),
  };
}

export function toAuditEvent(row: Row): AuditEvent {
  return {
    id: text(row.id),
    appointmentId: text(row.appointment_id),
    type: text(row.event_type) as AuditEvent["type"],
    actorId: text(row.actor_id),
    actorName: text(row.actor_name),
    summary: text(row.summary),
    createdAt: iso(row.created_at),
  };
}

export function toNotificationRecord(row: Row): NotificationRecord {
  return {
    id: text(row.id),
    appointmentId: text(row.appointment_id),
    ...(row.patient_id ? { patientId: text(row.patient_id) } : {}),
    channel: text(row.channel, "email") as NotificationRecord["channel"],
    recipient: text(row.recipient),
    template: text(row.template),
    status: text(row.status, "sent") as NotificationRecord["status"],
    ...(row.error ? { error: text(row.error) } : {}),
    ...(typeof row.attempts === "number" ? { attempts: row.attempts } : {}),
    ...(typeof row.attempts_remaining === "number"
      ? { attemptsRemaining: row.attempts_remaining }
      : {}),
    ...(row.next_attempt_at ? { nextAttemptAt: iso(row.next_attempt_at) } : {}),
    ...(row.locked_at ? { lockedAt: iso(row.locked_at) } : {}),
    ...(row.dedupe_key ? { dedupeKey: text(row.dedupe_key) } : {}),
    createdAt: iso(row.created_at),
    ...(row.updated_at ? { updatedAt: iso(row.updated_at) } : {}),
  };
}

export function doctorIdFromRow(row: Row): string | undefined {
  const doctors = row.doctors;
  if (!doctors) return undefined;
  if (Array.isArray(doctors)) {
    const first = doctors[0] as Row | undefined;
    return first?.id ? text(first.id) : undefined;
  }
  const single = doctors as Row;
  return single.id ? text(single.id) : undefined;
}

export function toUserAccount(
  row: Row,
  doctorId?: string,
): UserAccount {
  const phone = row.phone ? text(row.phone) : "";
  return {
    id: text(row.id),
    name: text(row.display_name),
    email: text(row.email),
    passwordHash: "",
    role: text(row.role, "patient") as UserAccount["role"],
    isGuest: boolean(row.is_guest),
    ...(doctorId ? { doctorId } : {}),
    ...(phone ? { phone } : {}),
    ...(boolean(row.reminder_opt_out) ? { reminderOptOut: true } : {}),
    createdAt: iso(row.created_at),
  };
}
