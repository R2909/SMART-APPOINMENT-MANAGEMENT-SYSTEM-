export type Role = "patient" | "doctor" | "admin";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";

export type SessionType = "in_person" | "online";
export type GenderPreference = "any" | "female" | "male";
export type DoctorGender = "female" | "male";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isGuest: boolean;
  doctorId?: string;
  phone?: string;
  /** Static-mode revocation counter embedded in the JWT (`sv` claim). */
  sessionVersion?: number;
  disabled?: boolean;
}

export interface Department {
  id: string;
  name: string;
  description: string;
}

export interface Doctor {
  id: string;
  name: string;
  title: string;
  departmentId: string;
  bio: string;
  image: string;
  languages: string[];
  sessionTypes: SessionType[];
  gender: DoctorGender;
  yearsExperience: number;
  isActive: boolean;
}

export interface DoctorWithDepartment extends Doctor {
  departmentName: string;
  nextSlot?: string;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  isActive: boolean;
}

export interface AvailabilityRule {
  doctorId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
}

export interface AvailabilityException {
  id?: string;
  doctorId: string;
  date: string;
  kind?: "block" | "extra";
  startTime?: string;
  endTime?: string;
  isClosed?: boolean;
  reason?: string;
  note?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  doctorId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  sessionType: SessionType;
  genderPreference: GenderPreference;
  reason?: string;
  idempotencyKey?: string;
  /**
   * Deadline of a `pending` hold (mirrors `appointments.expires_at`). Absent for
   * rows that never carried a hold (confirmed/completed/cancelled/no_show) and
   * for legacy seed data written before the expiry feature.
   */
  expiresAt?: string;
  /** When the expiry sweeper cancelled the hold (mirrors `appointments.expired_at`). */
  expiredAt?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  cancelledBy?: string;
  cancellationReason?: string;
}

export interface TimeSlot {
  startAt: string;
  endAt: string;
  label: string;
  secondaryLabel: string;
  available: boolean;
  reason?: string;
}

export interface AvailabilityDay {
  date: string;
  label: string;
  slots: TimeSlot[];
}

export type NotificationStatus =
  | "pending"
  | "sending"
  | "sent"
  | "failed"
  | "suppressed";

export interface NotificationRecord {
  id: string;
  appointmentId: string;
  /**
   * Owner of the notification (the appointment's patient). Optional because
   * historical rows and non-patient recipients may not carry one; when present
   * it is what the patient RLS policy on `notifications` matches.
   */
  patientId?: string;
  channel: "email" | "sms" | "in_app";
  recipient: string;
  template: string;
  status: NotificationStatus;
  error?: string;
  /** Delivery attempts made so far (incremented when a worker claims the row). */
  attempts?: number;
  /** Remaining attempts before the row becomes terminal `failed`. */
  attemptsRemaining?: number;
  /** Earliest time the worker may claim a pending row again. */
  nextAttemptAt?: string;
  /** Set while status is `sending`; stale locks are reclaimable. */
  lockedAt?: string;
  /** Unique key for reminder uniqueness (e.g. `reminder24:<appointmentId>`). */
  dedupeKey?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditEvent {
  id: string;
  appointmentId: string;
  type:
    | "appointment.created"
    | "appointment.approved"
    | "appointment.rejected"
    | "appointment.rescheduled"
    | "appointment.cancelled"
    | "appointment.completed"
    | "appointment.no_show";
  actorId: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  isGuest: boolean;
  doctorId?: string;
  phone?: string;
  /** Bumped by sign-out-all in static mode; checked against the JWT `sv`. */
  sessionVersion?: number;
  /** Disabled staff accounts cannot sign in. */
  disabled?: boolean;
  /** Reminder opt-out flag (profiles.reminder_opt_out in migration 0014). */
  reminderOptOut?: boolean;
  createdAt: string;
}

/** One opaque-keyed login limiter counter (mirrors `public.login_attempts`). */
export interface LoginAttemptRecord {
  key: string;
  failureCount: number;
  windowStart: string;
  lockedUntil?: string;
  updatedAt: string;
}

/** Single-use password-reset token (static mode; stored hashed). */
export interface PasswordResetTokenRecord {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface StaffAuditEvent {
  id: string;
  type: "staff.invited" | "staff.disabled" | "staff.enabled";
  actorId: string;
  actorName: string;
  targetId: string;
  targetEmail: string;
  summary: string;
  createdAt: string;
}

export type UserRecord = UserAccount;

export interface AppointmentWithDetails extends Appointment {
  doctorName: string;
  doctorImage: string;
  doctorTitle: string;
  serviceName: string;
  serviceDuration: number;
  departmentName: string;
}

export interface AdminStats {
  today: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  completed: number;
  doctors: number;
  services: number;
  outbox: number;
}
