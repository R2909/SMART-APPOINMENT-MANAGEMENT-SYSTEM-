import "server-only";

import { AppError } from "@/lib/domain/errors";
import {
  holdsSlot,
  isPendingHoldStale,
  mintPendingExpiry,
  normalizeSweepLimit,
} from "@/lib/domain/appointment-expiry";
import type { Appointment } from "@/lib/domain/types";
import { getStore, withStoreLock } from "@/lib/store";
import { overlaps } from "@/lib/time";
import type {
  AppointmentRepository,
  CreateAppointmentCommand,
  CreateAppointmentOutcome,
} from "@/lib/repositories/ports";

/**
 * Static (in-memory) appointment adapter.
 *
 * `createIfSlotFree` is the only booking write. It serializes per doctor and
 * performs the idempotency replay, overlap check, and insert synchronously
 * inside the critical section (no `await` between check and mutation).
 *
 * Expiry parity with migration 0010: a new `pending` booking with a future start
 * gets a hold deadline (`mintPendingExpiry`), a stale hold stops occupying its
 * slot (`holdsSlot` == `private.blocks_slot`), and `expireStalePending` cancels
 * stale rows the way the cron sweep does. Seed rows without `expiresAt` keep
 * their pre-existing (blocking) behaviour.
 */
export function createStaticAppointmentRepository(): AppointmentRepository {
  return {
    async findById(appointmentId): Promise<Appointment | undefined> {
      return getStore().appointments.find((item) => item.id === appointmentId);
    },

    async listByPatient(patientId): Promise<Appointment[]> {
      return getStore().appointments.filter(
        (appointment) => appointment.patientId === patientId,
      );
    },

    async listByDoctor(doctorId): Promise<Appointment[]> {
      return getStore().appointments.filter(
        (appointment) => appointment.doctorId === doctorId,
      );
    },

    async listAll(): Promise<Appointment[]> {
      return [...getStore().appointments];
    },

    async listAllForWorker(): Promise<Appointment[]> {
      return [...getStore().appointments];
    },

    async listActiveByDoctor(doctorId): Promise<Appointment[]> {
      const now = new Date();
      return getStore().appointments.filter(
        (appointment) =>
          appointment.doctorId === doctorId && holdsSlot(appointment, now),
      );
    },

    async expireStalePending(limit): Promise<number> {
      const max = normalizeSweepLimit(limit);

      return withStoreLock("appointment-expiry", () => {
        const store = getStore();
        const now = new Date();
        const nowIso = now.toISOString();

        const candidates = store.appointments
          .filter((appointment) => isPendingHoldStale(appointment, now))
          .sort(
            (left, right) =>
              Date.parse(left.expiresAt ?? "") -
              Date.parse(right.expiresAt ?? ""),
          )
          .slice(0, max);

        for (const candidate of candidates) {
          const index = store.appointments.findIndex(
            (item) => item.id === candidate.id,
          );
          if (index === -1) continue;
          const swept: Appointment = {
            ...store.appointments[index],
            status: "cancelled",
            cancellationReason:
              store.appointments[index].cancellationReason ?? "EXPIRED",
            expiredAt: nowIso,
            version: store.appointments[index].version + 1,
            updatedAt: nowIso,
          };
          // 0010's trigger clears the deadline on any non-pending status.
          delete swept.expiresAt;
          store.appointments[index] = swept;
        }

        return candidates.length;
      });
    },

    async createIfSlotFree(
      command: CreateAppointmentCommand,
    ): Promise<CreateAppointmentOutcome> {
      const { appointment, idempotency } = command;

      return withStoreLock(`booking:${appointment.doctorId}`, () => {
        const store = getStore();

        // 1. Idempotency is resolved in the same critical section as the write.
        if (idempotency) {
          const mapKey = `${idempotency.actorId}:${idempotency.key}`;
          const existingRecord = store.idempotency[mapKey];
          if (existingRecord) {
            if (existingRecord.fingerprint !== idempotency.fingerprint) {
              return {
                type: "conflict",
                code: "IDEMPOTENCY_KEY_REUSED",
              } satisfies CreateAppointmentOutcome;
            }
            const existing = store.appointments.find(
              (item) => item.id === existingRecord.appointmentId,
            );
            if (existing) {
              return { type: "replayed", appointment: existing };
            }
          }
        }

        // 2. Overlap check + insert happen with no await in between.
        const now = new Date();
        const conflict = store.appointments.some(
          (item) =>
            item.doctorId === appointment.doctorId &&
            holdsSlot(item, now) &&
            overlaps(
              appointment.startAt,
              appointment.endAt,
              item.startAt,
              item.endAt,
            ),
        );
        if (conflict) {
          return { type: "conflict", code: "SLOT_TAKEN" };
        }

        // Mirror the DB trigger: a pending hold gets a deadline clamped to its
        // start. Past-start fixtures keep no deadline (see mintPendingExpiry).
        const stored: Appointment = { ...appointment };
        if (stored.status === "pending" && !stored.expiresAt) {
          const deadline = mintPendingExpiry(stored.startAt, now);
          if (deadline) stored.expiresAt = deadline;
        }

        store.appointments.unshift(stored);

        if (idempotency) {
          store.idempotency[`${idempotency.actorId}:${idempotency.key}`] = {
            fingerprint: idempotency.fingerprint,
            appointmentId: stored.id,
            createdAt: stored.createdAt,
          };
        }

        return { type: "created", appointment: stored };
      });
    },

    async save(appointment): Promise<Appointment> {
      return withStoreLock(`booking:${appointment.doctorId}`, () => {
        const store = getStore();
        const index = store.appointments.findIndex(
          (item) => item.id === appointment.id,
        );
        if (index === -1) {
          store.appointments.unshift(appointment);
          return appointment;
        }

        const stored = store.appointments[index];
        const isActive = appointment.status !== "cancelled";
        const timeChanged =
          stored.startAt !== appointment.startAt ||
          stored.endAt !== appointment.endAt;

        // Guard a reschedule race: the new range must still be free. Status
        // transitions that keep the same range skip this check.
        if (isActive && timeChanged) {
          const now = new Date();
          const conflict = store.appointments.some(
            (item) =>
              item.id !== appointment.id &&
              item.doctorId === appointment.doctorId &&
              holdsSlot(item, now) &&
              overlaps(
                appointment.startAt,
                appointment.endAt,
                item.startAt,
                item.endAt,
              ),
          );
          if (conflict) {
            throw new AppError("SLOT_TAKEN");
          }
        }

        // Mirror 0010's deadline maintenance: entry into pending mints a fresh
        // hold (a reschedule clears and re-mints it); any other status clears it.
        const next: Appointment = { ...appointment };
        if (next.status !== "pending") {
          delete next.expiresAt;
        } else if (timeChanged || !next.expiresAt) {
          const deadline = mintPendingExpiry(next.startAt, new Date());
          if (deadline) next.expiresAt = deadline;
        }

        store.appointments[index] = next;
        return next;
      });
    },
  };
}
