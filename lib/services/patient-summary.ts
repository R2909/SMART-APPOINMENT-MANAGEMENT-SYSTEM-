import type { AppointmentWithDetails } from "@/lib/domain/types";

/**
 * Account dashboard counters.
 *
 * This is a pure aggregation over the lists returned by
 * `lib/services/queries.ts`, kept free of `server-only` imports so it can be
 * unit-tested and reused by any presentation layer.
 */
export interface PatientAppointmentSummary {
  /** Appointments whose end time is still ahead and that are not cancelled. */
  upcoming: number;
  /** Upcoming appointments that still wait for admin approval. */
  pending: number;
  /** Past appointments that were actually delivered. */
  completed: number;
  /** Past appointments the patient (or staff) cancelled. */
  cancelled: number;
  /** Everything the patient area lists under "past". */
  past: number;
  /** `upcoming + past` — the two patient queries never overlap. */
  total: number;
}

export function summarizePatientAppointments(
  upcoming: readonly AppointmentWithDetails[],
  past: readonly AppointmentWithDetails[],
): PatientAppointmentSummary {
  return {
    upcoming: upcoming.length,
    pending: upcoming.filter((item) => item.status === "pending").length,
    completed: past.filter((item) => item.status === "completed").length,
    cancelled: past.filter((item) => item.status === "cancelled").length,
    past: past.length,
    total: upcoming.length + past.length,
  };
}
