/**
 * Repository ports (data-access contracts).
 *
 * The service layer depends only on these interfaces. Adapters live under
 * `lib/repositories/static` (in-memory demo) and `lib/repositories/supabase`
 * (later pass). Ports are isomorphic: no `next/*`, no Supabase client, and no
 * `server-only`, so they may be referenced from tests and type-only imports.
 *
 * All methods are async so the static and Supabase adapters are interchangeable.
 */

import type {
  Appointment,
  AuditEvent,
  AvailabilityException,
  AvailabilityRule,
  Department,
  Doctor,
  DoctorGender,
  DoctorWithDepartment,
  NotificationRecord,
  Role,
  Service,
  SessionType,
  UserAccount,
} from "@/lib/domain/types";

/** Stored idempotency record. Scope is `(actorId, key)`. */
export interface IdempotencyRecord {
  fingerprint: string;
  appointmentId: string;
  createdAt: string;
}

/** Result of an atomic "create appointment if the slot is free" write. */
export type CreateAppointmentOutcome =
  | { type: "created"; appointment: Appointment }
  | { type: "replayed"; appointment: Appointment }
  | {
      type: "conflict";
      code: "SLOT_TAKEN" | "IDEMPOTENCY_KEY_REUSED";
    };

/**
 * Command for {@link AppointmentRepository.createIfSlotFree}.
 *
 * The service builds the appointment (id, timestamps, normalized payload) and
 * hands the adapter an optional idempotency fingerprint. The adapter owns the
 * final race decision: replay, overlap check, and insert.
 */
export interface CreateAppointmentCommand {
  appointment: Appointment;
  idempotency?: {
    actorId: string;
    key: string;
    fingerprint: string;
  };
}

export interface DoctorFilter {
  serviceId?: string;
  sessionType?: SessionType;
  gender?: DoctorGender;
  /** Include inactive doctors. Defaults to active-only. */
  includeInactive?: boolean;
}

/** Whitelisted doctor-owned display fields (D8). Never includes role/active flags. */
export interface DoctorProfilePatch {
  name: string;
  title: string;
  bio: string;
  languages: string[];
  sessionTypes: SessionType[];
}

export interface CatalogRepository {
  listDepartments(): Promise<Department[]>;
  listServices(options?: { includeInactive?: boolean }): Promise<Service[]>;
  getService(serviceId: string): Promise<Service | undefined>;
  getDepartment(departmentId: string): Promise<Department | undefined>;
  getDoctor(doctorId: string): Promise<Doctor | undefined>;
  listDoctors(filter?: DoctorFilter): Promise<Doctor[]>;
  getDoctorWithDepartment(
    doctorId: string,
  ): Promise<DoctorWithDepartment | undefined>;
  getDoctorServices(doctorId: string): Promise<Service[]>;
  getDoctorsForService(serviceId: string): Promise<Doctor[]>;
  doctorOffersService(doctorId: string, serviceId: string): Promise<boolean>;
  listDoctorServiceLinks(): Promise<{ doctorId: string; serviceId: string }[]>;
  updateDoctorActive(
    doctorId: string,
    isActive: boolean,
  ): Promise<Doctor | undefined>;
  updateServiceActive(
    serviceId: string,
    isActive: boolean,
  ): Promise<Service | undefined>;
  /** Doctor self-service update of whitelisted display fields (D8). */
  updateDoctorProfile(
    doctorId: string,
    patch: DoctorProfilePatch,
  ): Promise<Doctor | undefined>;
}

export interface AvailabilityRepository {
  listRules(
    doctorId: string,
    weekday?: number,
  ): Promise<AvailabilityRule[]>;
  listExceptions(
    doctorId: string,
    date?: string,
  ): Promise<AvailabilityException[]>;
  /**
   * Time-only busy ranges for a doctor. This is intentionally not a list of
   * appointments: public availability must never expose patient data.
   */
  listBusyRanges(
    doctorId: string,
    from: string,
    to: string,
  ): Promise<{ startAt: string; endAt: string }[]>;
  /**
   * Replaces the weekly rules for a doctor. When `exceptions` is provided the
   * doctor's exceptions are replaced too; when omitted they are left untouched.
   */
  replaceSchedule(
    doctorId: string,
    rules: AvailabilityRule[],
    exceptions?: AvailabilityException[],
  ): Promise<void>;
}

export interface AppointmentRepository {
  findById(appointmentId: string): Promise<Appointment | undefined>;
  listByPatient(patientId: string): Promise<Appointment[]>;
  listByDoctor(doctorId: string): Promise<Appointment[]>;
  listAll(): Promise<Appointment[]>;
  /**
   * Same rows as `listAll`, for trusted background jobs (cron worker) that
   * run without a user session. Supabase uses the service-role client; never
   * call this from a user-facing request path.
   */
  listAllForWorker(): Promise<Appointment[]>;
  /** Appointments that still occupy the doctor's calendar (excludes cancelled). */
  listActiveByDoctor(doctorId: string): Promise<Appointment[]>;
  /**
   * Cancels up to `limit` `pending` appointments whose hold deadline passed and
   * returns how many rows were swept. Idempotent; safe to call repeatedly.
   * Supabase delegates to `public.expire_stale_appointments(int)` (service_role
   * only, migration 0010); the static adapter sweeps the in-memory store.
   */
  expireStalePending(limit: number): Promise<number>;
  /**
   * Atomic booking write. Resolves idempotency replay, checks for an active
   * overlap, and inserts under a per-doctor lock (static) or transaction
   * (Supabase) — never "check in the service, insert later".
   */
  createIfSlotFree(
    command: CreateAppointmentCommand,
  ): Promise<CreateAppointmentOutcome>;
  /** Persists a mutated appointment (status/time changes). */
  save(appointment: Appointment): Promise<Appointment>;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserAccount | undefined>;
  findById(userId: string): Promise<UserAccount | undefined>;
  /**
   * Same lookup as `findById`, for trusted background jobs (cron worker) that
   * run without a user session. Supabase uses the service-role client.
   */
  findByIdForWorker(userId: string): Promise<UserAccount | undefined>;
  list(): Promise<UserAccount[]>;
  create(user: UserAccount): Promise<UserAccount>;
  findDemoByRole(role: Role): Promise<UserAccount | undefined>;
  /** Updates the self-service contact phone (#12 D8 / profiles.phone). */
  updatePhone(userId: string, phone: string): Promise<void>;
  /** Mirrors a doctor's edited display name onto profiles.display_name (#52). */
  updateDisplayName(userId: string, name: string): Promise<void>;
  /** Static-mode password update after a verified reset token (#15). */
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  /** Staff disable/enable primitive (#15). */
  setDisabled(userId: string, disabled: boolean): Promise<UserAccount | undefined>;
  /** Static-mode sign-out-all counter (#15); Supabase is a documented no-op. */
  setSessionVersion(userId: string, version: number): Promise<void>;
}

export interface NotificationRepository {
  append(record: NotificationRecord): Promise<void>;
  list(): Promise<NotificationRecord[]>;
  listByPatient(patientId: string): Promise<NotificationRecord[]>;
  /**
   * Atomically claims up to `limit` due rows: `pending` rows whose
   * `nextAttemptAt` is null/past plus `sending` rows whose `lockedAt` is at or
   * before `staleLockBeforeIso` (crashed worker recovery). Each claimed row is
   * marked `sending`, stamped with `lockedAt`, and has `attempts` incremented.
   */
  claimBatch(
    limit: number,
    nowIso: string,
    staleLockBeforeIso: string,
  ): Promise<NotificationRecord[]>;
  /** Merges `patch` into the record; `undefined` on nullable fields clears them. */
  update(
    id: string,
    patch: Partial<Omit<NotificationRecord, "id" | "createdAt">>,
  ): Promise<void>;
  findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | undefined>;
}

export interface AuditRepository {
  append(event: AuditEvent): Promise<void>;
  list(appointmentId?: string): Promise<AuditEvent[]>;
}

export interface IdempotencyRepository {
  get(
    actorId: string,
    key: string,
  ): Promise<IdempotencyRecord | undefined>;
  save(
    actorId: string,
    key: string,
    record: IdempotencyRecord,
  ): Promise<void>;
}

/** Aggregate of every port the application depends on. */
export interface Repositories {
  catalog: CatalogRepository;
  availability: AvailabilityRepository;
  appointments: AppointmentRepository;
  users: UserRepository;
  notifications: NotificationRepository;
  audit: AuditRepository;
  idempotency: IdempotencyRepository;
}
