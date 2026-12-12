import { describe, expect, it } from "vitest";

import type { AppointmentWithDetails } from "@/lib/domain/types";
import { summarizePatientAppointments } from "@/lib/services/patient-summary";
import { makeAppointment } from "../helpers/fixtures";

function detailed(
  overrides: Partial<AppointmentWithDetails> = {},
): AppointmentWithDetails {
  return {
    ...makeAppointment(),
    doctorName: "د. تجريبي",
    doctorImage: "/images/doctor-1.jpg",
    doctorTitle: "أخصائي",
    serviceName: "استشارة أولى",
    serviceDuration: 50,
    departmentName: "القلق والتوتر",
    ...overrides,
  };
}

describe("summarizePatientAppointments — account dashboard counters", () => {
  it("counts upcoming, pending, completed and cancelled without overlap", () => {
    const upcoming = [
      detailed({ id: "a-1", status: "confirmed" }),
      detailed({ id: "a-2", status: "pending" }),
    ];
    const past = [
      detailed({ id: "a-3", status: "completed" }),
      detailed({ id: "a-4", status: "cancelled" }),
      detailed({ id: "a-5", status: "completed" }),
    ];

    expect(summarizePatientAppointments(upcoming, past)).toEqual({
      upcoming: 2,
      pending: 1,
      completed: 2,
      cancelled: 1,
      past: 3,
      total: 5,
    });
  });

  it("returns zeroed counters for a patient with no appointments", () => {
    expect(summarizePatientAppointments([], [])).toEqual({
      upcoming: 0,
      pending: 0,
      completed: 0,
      cancelled: 0,
      past: 0,
      total: 0,
    });
  });

  it("does not count a pending past appointment as pending", () => {
    // `getPastPatientAppointments` can list a still-pending appointment whose
    // end time already passed; that is history, not a live request.
    const summary = summarizePatientAppointments(
      [],
      [detailed({ status: "pending" })],
    );

    expect(summary.pending).toBe(0);
    expect(summary.past).toBe(1);
    expect(summary.total).toBe(1);
  });
});
