import "server-only";

import { AppError } from "@/lib/domain/errors";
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

    async listActiveByDoctor(doctorId): Promise<Appointment[]> {
      return getStore().appointments.filter(
        (appointment) =>
          appointment.doctorId === doctorId &&
          appointment.status !== "cancelled",
      );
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
        const conflict = store.appointments.some(
          (item) =>
            item.doctorId === appointment.doctorId &&
            item.status !== "cancelled" &&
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

        store.appointments.unshift(appointment);

        if (idempotency) {
          store.idempotency[`${idempotency.actorId}:${idempotency.key}`] = {
            fingerprint: idempotency.fingerprint,
            appointmentId: appointment.id,
            createdAt: appointment.createdAt,
          };
        }

        return { type: "created", appointment };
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
          const conflict = store.appointments.some(
            (item) =>
              item.id !== appointment.id &&
              item.doctorId === appointment.doctorId &&
              item.status !== "cancelled" &&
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

        store.appointments[index] = appointment;
        return appointment;
      });
    },
  };
}
