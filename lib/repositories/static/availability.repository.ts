import "server-only";

import type {
  AvailabilityException,
  AvailabilityRule,
} from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type { AvailabilityRepository } from "@/lib/repositories/ports";

/** Static (in-memory) availability adapter. */
export function createStaticAvailabilityRepository(): AvailabilityRepository {
  return {
    async listRules(
      doctorId,
      weekday,
    ): Promise<AvailabilityRule[]> {
      return getStore().availabilityRules.filter(
        (rule) =>
          rule.doctorId === doctorId &&
          (weekday === undefined || rule.weekday === weekday),
      );
    },

    async listExceptions(
      doctorId,
      date,
    ): Promise<AvailabilityException[]> {
      return getStore().availabilityExceptions.filter(
        (exception) =>
          exception.doctorId === doctorId &&
          (date === undefined || exception.date === date),
      );
    },

    async listBusyRanges(
      doctorId,
      from,
      to,
    ): Promise<{ startAt: string; endAt: string }[]> {
      const fromMs = new Date(from).getTime();
      const toMs = new Date(to).getTime();
      return getStore()
        .appointments.filter(
          (appointment) =>
            appointment.doctorId === doctorId &&
            appointment.status !== "cancelled" &&
            new Date(appointment.startAt).getTime() < toMs &&
            new Date(appointment.endAt).getTime() > fromMs,
        )
        .map((appointment) => ({
          startAt: appointment.startAt,
          endAt: appointment.endAt,
        }));
    },

    async replaceSchedule(doctorId, rules, exceptions): Promise<void> {
      const store = getStore();
      store.availabilityRules = [
        ...store.availabilityRules.filter(
          (rule) => rule.doctorId !== doctorId,
        ),
        ...rules,
      ];
      if (exceptions !== undefined) {
        store.availabilityExceptions = [
          ...store.availabilityExceptions.filter(
            (exception) => exception.doctorId !== doctorId,
          ),
          ...exceptions,
        ];
      }
    },
  };
}
