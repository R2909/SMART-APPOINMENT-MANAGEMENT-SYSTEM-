import { hashPassword } from "@/lib/auth/password";
import type {
  Appointment,
  AuditEvent,
  AvailabilityException,
  AvailabilityRule,
  Department,
  Doctor,
  LoginAttemptRecord,
  NotificationRecord,
  PasswordResetTokenRecord,
  Service,
  StaffAuditEvent,
  UserAccount,
} from "@/lib/domain/types";
import { createSeedData } from "@/lib/data/seed";

export interface IdempotencyRecord {
  fingerprint: string;
  appointmentId: string;
  createdAt: string;
}

export interface StoreState {
  departments: Department[];
  doctors: Doctor[];
  services: Service[];
  doctorServices: { doctorId: string; serviceId: string }[];
  availabilityRules: AvailabilityRule[];
  availabilityExceptions: AvailabilityException[];
  appointments: Appointment[];
  users: UserAccount[];
  notifications: NotificationRecord[];
  auditEvents: AuditEvent[];
  /** Login/registration limiter counters keyed by opaque hash (#15). */
  loginAttempts: Record<string, LoginAttemptRecord>;
  /** Hashed, single-use password reset tokens (static mode, #15). */
  passwordResetTokens: PasswordResetTokenRecord[];
  /** Staff invite/disable audit trail (static mode, #15). */
  staffAuditEvents: StaffAuditEvent[];
  /** Key: `${actorId}:${idempotencyKey}`. */
  idempotency: Record<string, IdempotencyRecord>;
  /** In-process queues, keyed by resource (e.g. `doctor:d1`). */
  locks: Map<string, Promise<void>>;
  seededAt: string;
}

const GLOBAL_STORE_KEY = "__SMART_APPOINTMENTS_STORE__";

type GlobalWithStore = typeof globalThis & {
  [GLOBAL_STORE_KEY]?: StoreState;
};

function buildStore(): StoreState {
  const now = new Date();
  const seed = createSeedData(now);

  const users: UserAccount[] = seed.users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email.toLowerCase(),
    role: user.role,
    isGuest: user.isGuest,
    ...(user.doctorId ? { doctorId: user.doctorId } : {}),
    sessionVersion: 0,
    disabled: false,
    passwordHash: hashPassword(user.password),
    createdAt: user.createdAt ?? now.toISOString(),
  }));

  return {
    departments: seed.departments,
    doctors: seed.doctors,
    services: seed.services,
    doctorServices: seed.doctorServices,
    availabilityRules: seed.availabilityRules,
    availabilityExceptions: seed.availabilityExceptions,
    appointments: seed.appointments,
    users,
    notifications: [],
    auditEvents: [],
    loginAttempts: {},
    passwordResetTokens: [],
    staffAuditEvents: [],
    idempotency: {},
    locks: new Map<string, Promise<void>>(),
    seededAt: now.toISOString(),
  };
}

/** Returns the process-wide singleton store, seeding it on first use. */
export function getStore(): StoreState {
  const globalStore = globalThis as GlobalWithStore;
  if (!globalStore[GLOBAL_STORE_KEY]) {
    globalStore[GLOBAL_STORE_KEY] = buildStore();
  }
  return globalStore[GLOBAL_STORE_KEY];
}

/** Rebuilds the store from seed. Used by tests and local demos. */
export function resetStore(): StoreState {
  const globalStore = globalThis as GlobalWithStore;
  const next = buildStore();
  globalStore[GLOBAL_STORE_KEY] = next;
  return next;
}

/**
 * Serializes async work per key on the shared global instance so it survives
 * module reloads / HMR. The callback must perform its check-and-write
 * synchronously (no `await` between the check and the mutation).
 */
export async function withStoreLock<T>(
  key: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const store = getStore();
  const previous = store.locks.get(key) ?? Promise.resolve();

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => gate);
  store.locks.set(key, queued);

  await previous.catch(() => undefined);

  try {
    return await fn();
  } finally {
    release();
    if (store.locks.get(key) === queued) {
      store.locks.delete(key);
    }
  }
}

export { newId } from "@/lib/domain/ids";
