import { describe, expect, it } from "vitest";

import {
  addDaysKey,
  clinicDateToUtc,
  formatTime,
  overlaps,
  weekdayOf,
} from "@/lib/time";

describe("clinic time helpers", () => {
  it("interprets a clinic-local time as Asia/Riyadh (UTC+3)", () => {
    expect(clinicDateToUtc("2026-01-01", "09:00").toISOString()).toBe(
      "2026-01-01T06:00:00.000Z",
    );
  });

  it("formats an instant back in the clinic timezone", () => {
    expect(formatTime("2026-01-01T06:00:00.000Z")).toBe("09:00");
  });

  it("uses half-open intervals for overlap detection", () => {
    const aStart = "2026-01-01T09:00:00.000Z";
    const aEnd = "2026-01-01T10:00:00.000Z";

    // Adjacent slot: [10:00, 11:00) must not overlap [09:00, 10:00).
    expect(
      overlaps(aStart, aEnd, "2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z"),
    ).toBe(false);

    // Partial overlap must be detected.
    expect(
      overlaps(aStart, aEnd, "2026-01-01T09:30:00.000Z", "2026-01-01T10:30:00.000Z"),
    ).toBe(true);
  });

  it("adds days across month boundaries", () => {
    expect(addDaysKey("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDaysKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("computes the weekday in clinic time", () => {
    // 2026-01-01 is a Thursday.
    expect(weekdayOf("2026-01-01")).toBe(4);
  });
});
