import { describe, expect, it } from "vitest";

import {
  DOCTOR_APPOINTMENTS_PAGE_SIZE,
  filterDoctorAppointments,
  getUpcomingDoctorAppointments,
  isUpcomingAppointment,
  paginateDoctorAppointments,
  parseDoctorAppointmentsQuery,
  sortDoctorAppointmentsAsc,
  sortDoctorAppointmentsDesc,
} from "@/lib/services/doctor-appointments";
import type { AppointmentWithDetails } from "@/lib/domain/types";
import { makeAppointment } from "../helpers/fixtures";

// All fixture times are in December 2026; `NOW` sits in the middle of the month
// so both upcoming and past cases are deterministic.
const NOW = Date.parse("2026-12-15T12:00:00.000Z");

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

describe("parseDoctorAppointmentsQuery", () => {
  it("defaults to the all tab page 1 with no date range", () => {
    expect(parseDoctorAppointmentsQuery({})).toEqual({ tab: "all", page: 1 });
  });

  it("accepts a valid status tab, date range and page", () => {
    expect(
      parseDoctorAppointmentsQuery({
        status: "pending",
        from: "2026-12-01",
        to: "2026-12-31",
        page: "2",
      }),
    ).toEqual({
      tab: "pending",
      from: "2026-12-01",
      to: "2026-12-31",
      page: 2,
    });
  });

  it("falls back on unknown tabs, bad dates and invalid pages", () => {
    expect(
      parseDoctorAppointmentsQuery({
        status: "archived",
        from: "yesterday",
        to: "2026-13-99",
        page: "0",
      }),
    ).toEqual({ tab: "all", page: 1 });
    expect(parseDoctorAppointmentsQuery({ page: "-3" })).toEqual({
      tab: "all",
      page: 1,
    });
  });

  it("treats empty tab as absent and parses pages strictly", () => {
    expect(
      parseDoctorAppointmentsQuery({ tab: "", status: "pending" }),
    ).toEqual({ tab: "pending", page: 1 });
    expect(parseDoctorAppointmentsQuery({ page: "2abc" })).toEqual({
      tab: "all",
      page: 1,
    });
    expect(parseDoctorAppointmentsQuery({ page: "03" })).toEqual({
      tab: "all",
      page: 3,
    });
  });

  it("swaps a reversed date range and reads array params", () => {
    expect(
      parseDoctorAppointmentsQuery({
        status: ["confirmed", "pending"],
        from: ["2026-12-20"],
        to: ["2026-12-10"],
      }),
    ).toEqual({
      tab: "confirmed",
      from: "2026-12-10",
      to: "2026-12-20",
      page: 1,
    });
  });

  it("accepts the `tab` alias as well as `status`", () => {
    expect(parseDoctorAppointmentsQuery({ tab: "upcoming" })).toEqual({
      tab: "upcoming",
      page: 1,
    });
  });
});

describe("upcoming definition", () => {
  it("treats an appointment whose end time has not passed as upcoming", () => {
    const inProgress = detailed({
      startAt: "2026-12-15T11:30:00.000Z",
      endAt: "2026-12-15T12:20:00.000Z",
      status: "confirmed",
    });
    const future = detailed({
      id: "a-future",
      startAt: "2026-12-16T07:00:00.000Z",
      endAt: "2026-12-16T07:50:00.000Z",
      status: "pending",
    });
    const ended = detailed({
      id: "a-past",
      startAt: "2026-12-15T10:00:00.000Z",
      endAt: "2026-12-15T10:50:00.000Z",
      status: "confirmed",
    });
    const cancelled = detailed({
      id: "a-cancelled",
      startAt: "2026-12-16T09:00:00.000Z",
      endAt: "2026-12-16T09:50:00.000Z",
      status: "cancelled",
    });
    // Day-1 review: completed/no_show are history even when their clock time
    // is still in the future.
    const futureCompleted = detailed({
      id: "a-future-completed",
      startAt: "2026-12-18T09:00:00.000Z",
      endAt: "2026-12-18T09:50:00.000Z",
      status: "completed",
    });
    const futureNoShow = detailed({
      id: "a-future-noshow",
      startAt: "2026-12-19T09:00:00.000Z",
      endAt: "2026-12-19T09:50:00.000Z",
      status: "no_show",
    });

    expect(isUpcomingAppointment(inProgress, NOW)).toBe(true);
    expect(isUpcomingAppointment(future, NOW)).toBe(true);
    expect(isUpcomingAppointment(ended, NOW)).toBe(false);
    expect(isUpcomingAppointment(cancelled, NOW)).toBe(false);
    expect(isUpcomingAppointment(futureCompleted, NOW)).toBe(false);
    expect(isUpcomingAppointment(futureNoShow, NOW)).toBe(false);
    expect(
      getUpcomingDoctorAppointments(
        [
          inProgress,
          future,
          ended,
          cancelled,
          futureCompleted,
          futureNoShow,
        ],
        NOW,
      ),
    ).toHaveLength(2);
  });

  it("buckets clinic-local dates around Riyadh midnight, not UTC", () => {
    // 22:30Z on Dec 22 = 01:30 on Dec 23 in Asia/Riyadh.
    const lateNight = detailed({
      id: "late-night",
      startAt: "2026-12-22T22:30:00.000Z",
      endAt: "2026-12-22T23:20:00.000Z",
    });
    expect(
      filterDoctorAppointments(
        [lateNight],
        { tab: "all", from: "2026-12-23", to: "2026-12-23" },
        NOW,
      ).map((item) => item.id),
    ).toEqual(["late-night"]);
    expect(
      filterDoctorAppointments(
        [lateNight],
        { tab: "all", from: "2026-12-22", to: "2026-12-22" },
        NOW,
      ),
    ).toEqual([]);
  });
});

describe("filterDoctorAppointments", () => {
  const list = [
    detailed({ id: "p1", status: "pending" }),
    detailed({ id: "c1", status: "confirmed" }),
    detailed({ id: "done1", status: "completed" }),
    detailed({ id: "canc1", status: "cancelled" }),
    detailed({ id: "ns1", status: "no_show" }),
  ];

  it("filters by status", () => {
    expect(
      filterDoctorAppointments(list, { tab: "pending" }, NOW).map((a) => a.id),
    ).toEqual(["p1"]);
    expect(
      filterDoctorAppointments(list, { tab: "no_show" }, NOW).map((a) => a.id),
    ).toEqual(["ns1"]);
  });

  it("filters by the shared upcoming helper", () => {
    const dated = [
      detailed({
        id: "future",
        status: "confirmed",
        startAt: "2026-12-20T07:00:00.000Z",
        endAt: "2026-12-20T07:50:00.000Z",
      }),
      detailed({
        id: "past",
        status: "confirmed",
        startAt: "2026-12-01T07:00:00.000Z",
        endAt: "2026-12-01T07:50:00.000Z",
      }),
    ];
    expect(
      filterDoctorAppointments(dated, { tab: "upcoming" }, NOW).map((a) => a.id),
    ).toEqual(["future"]);
  });

  it("filters by inclusive clinic-local date range", () => {
    const dated = [
      detailed({
        id: "dec10",
        startAt: "2026-12-10T10:00:00.000Z",
        endAt: "2026-12-10T10:50:00.000Z",
      }),
      detailed({
        id: "dec20",
        startAt: "2026-12-20T10:00:00.000Z",
        endAt: "2026-12-20T10:50:00.000Z",
      }),
      detailed({
        id: "dec30",
        startAt: "2026-12-30T10:00:00.000Z",
        endAt: "2026-12-30T10:50:00.000Z",
      }),
    ];
    expect(
      filterDoctorAppointments(
        dated,
        { tab: "all", from: "2026-12-10", to: "2026-12-20" },
        NOW,
      ).map((a) => a.id),
    ).toEqual(["dec10", "dec20"]);
  });
});

describe("pagination", () => {
  const list = Array.from({ length: 25 }, (_, index) => index + 1);

  it("returns the configured page size", () => {
    const page = paginateDoctorAppointments(list, 1);
    expect(DOCTOR_APPOINTMENTS_PAGE_SIZE).toBe(10);
    expect(page.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(page).toMatchObject({ page: 1, totalPages: 3, total: 25 });
  });

  it("clamps a page above the last page and returns the tail", () => {
    const page = paginateDoctorAppointments(list, 99);
    expect(page.page).toBe(3);
    expect(page.items).toEqual([21, 22, 23, 24, 25]);
  });

  it("returns one page for an empty list and clamps invalid pages to 1", () => {
    expect(paginateDoctorAppointments([], 1)).toMatchObject({
      items: [],
      page: 1,
      totalPages: 1,
      total: 0,
    });
    expect(paginateDoctorAppointments(list, -2).page).toBe(1);
  });

  it("treats non-positive or non-finite page sizes as the default", () => {
    expect(paginateDoctorAppointments(list, 1, 0).pageSize).toBe(
      DOCTOR_APPOINTMENTS_PAGE_SIZE,
    );
    expect(paginateDoctorAppointments(list, 1, Number.NaN).pageSize).toBe(
      DOCTOR_APPOINTMENTS_PAGE_SIZE,
    );
    expect(paginateDoctorAppointments(list, 1, 4.9).items).toHaveLength(4);
  });
});

describe("sorting", () => {
  const a = detailed({
    id: "a",
    startAt: "2026-12-10T07:00:00.000Z",
    endAt: "2026-12-10T07:50:00.000Z",
  });
  const b = detailed({
    id: "b",
    startAt: "2026-12-20T07:00:00.000Z",
    endAt: "2026-12-20T07:50:00.000Z",
  });

  it("sorts descending for history and ascending for queues", () => {
    expect(sortDoctorAppointmentsDesc([a, b]).map((item) => item.id)).toEqual([
      "b",
      "a",
    ]);
    expect(sortDoctorAppointmentsAsc([a, b]).map((item) => item.id)).toEqual([
      "a",
      "b",
    ]);
  });
});
