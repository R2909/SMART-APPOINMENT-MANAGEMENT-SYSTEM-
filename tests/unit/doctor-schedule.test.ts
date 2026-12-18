import { beforeEach, describe, expect, it } from "vitest";

import type { SessionUser } from "@/lib/domain/types";
import { getDoctorSchedule, updateDoctorSchedule } from "@/lib/services/schedule";
import { getStore, resetStore } from "@/lib/store";

const doctorUser: SessionUser = {
  id: "u-doctor",
  name: "د. سارة العتيبي",
  email: "doctor@demo.com",
  role: "doctor",
  isGuest: false,
  doctorId: "d1",
};

const otherDoctorUser: SessionUser = {
  ...doctorUser,
  id: "u-doctor-2",
  doctorId: "d2",
};

const adminUser: SessionUser = {
  id: "u-admin",
  name: "أحمد المدير",
  email: "admin@demo.com",
  role: "admin",
  isGuest: false,
};

const patientUser: SessionUser = {
  id: "u-patient",
  name: "مريض اختبار",
  email: "patient@demo.com",
  role: "patient",
  isGuest: false,
};

const rule = (weekday: number, startTime = "10:00", endTime = "16:00") => ({
  weekday,
  startTime,
  endTime,
  slotMinutes: 30,
  bufferMinutes: 10,
});

beforeEach(() => {
  resetStore();
});

describe("updateDoctorSchedule authorization", () => {
  it("lets a doctor replace their own rules and exceptions", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(1)],
      exceptions: [{ date: "2026-12-20", isClosed: true, note: "إجازة" }],
    });

    expect(result.ok).toBe(true);
    const stored = await getDoctorSchedule("d1");
    expect(stored.rules).toHaveLength(1);
    expect(stored.rules[0]).toMatchObject({ weekday: 1, startTime: "10:00" });
    expect(stored.exceptions).toHaveLength(1);
    expect(stored.exceptions[0]).toMatchObject({
      date: "2026-12-20",
      isClosed: true,
    });
  });

  it("rejects a doctor editing another doctor's schedule", async () => {
    const before = await getDoctorSchedule("d2");
    const result = await updateDoctorSchedule(doctorUser, {
      doctorId: "d2",
      rules: [rule(2)],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("FORBIDDEN");
    const after = await getDoctorSchedule("d2");
    expect(after.rules).toEqual(before.rules);
  });

  it("lets an admin edit any doctor's schedule", async () => {
    const result = await updateDoctorSchedule(adminUser, {
      doctorId: "d2",
      rules: [rule(3, "08:00", "12:00")],
    });

    expect(result.ok).toBe(true);
    const stored = await getDoctorSchedule("d2");
    expect(stored.rules).toHaveLength(1);
    expect(stored.rules[0]).toMatchObject({ weekday: 3, startTime: "08:00" });
  });

  it("rejects roles that are neither doctor nor admin", async () => {
    const result = await updateDoctorSchedule(patientUser, {
      doctorId: "d1",
      rules: [rule(1)],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("FORBIDDEN");
  });

  it("rejects an admin call without a target doctor", async () => {
    const result = await updateDoctorSchedule(adminUser, { rules: [rule(1)] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVALID_INPUT");
  });
});

describe("updateDoctorSchedule validation", () => {
  it("rejects an end time before the start with a field error", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(1, "18:00", "09:00")],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_INPUT");
      expect(result.error.fieldErrors?.["rules.0.endTime"]).toBeTruthy();
    }
    // The stored schedule is untouched when validation fails.
    const stored = await getDoctorSchedule("d1");
    expect(stored.rules).toHaveLength(5);
  });

  it("rejects two rules for the same weekday", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(1), rule(1, "11:00", "12:00")],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.fieldErrors?.["rules.1.weekday"]).toBeTruthy();
    }
  });

  it("requires hours for an open exception", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(1)],
      exceptions: [{ date: "2026-12-20", isClosed: false }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.fieldErrors?.["exceptions.0.startTime"]).toBeTruthy();
    }
  });

  it("keeps existing exceptions when the input omits them", async () => {
    const before = await getDoctorSchedule("d1");
    expect(before.exceptions.length).toBeGreaterThan(0);

    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(0)],
    });
    expect(result.ok).toBe(true);

    const after = await getDoctorSchedule("d1");
    expect(after.exceptions).toEqual(before.exceptions);
    expect(
      getStore().availabilityExceptions.filter(
        (exception) => exception.doctorId === "d1",
      ),
    ).toHaveLength(before.exceptions.length);
  });

  it("clears the whole week when only rules are replaced with none", async () => {
    const result = await updateDoctorSchedule(doctorUser, { rules: [] });
    expect(result.ok).toBe(true);
    const stored = await getDoctorSchedule("d1");
    expect(stored.rules).toHaveLength(0);
  });

  it("rejects an exception date in the wrong format", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: [rule(1)],
      exceptions: [{ date: "20/12/2026", isClosed: true }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.fieldErrors?.["exceptions.0.date"]).toBeTruthy();
    }
  });

  it("rejects more than seven rules", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      rules: Array.from({ length: 8 }, (_, index) =>
        rule(index % 7, "08:00", "09:00"),
      ),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVALID_INPUT");
  });
});

describe("updateDoctorSchedule ownership resolution", () => {
  it("ignores a doctorId that matches the session", async () => {
    const result = await updateDoctorSchedule(doctorUser, {
      doctorId: "d1",
      rules: [rule(4)],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.doctorId).toBe("d1");
  });

  it("still rejects a mismatch between session and payload", async () => {
    expect(otherDoctorUser.doctorId).toBe("d2");
    const result = await updateDoctorSchedule(otherDoctorUser, {
      doctorId: "d1",
      rules: [rule(4)],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("FORBIDDEN");
  });
});
