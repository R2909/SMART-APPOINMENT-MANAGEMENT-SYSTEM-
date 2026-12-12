import { describe, expect, it } from "vitest";

import {
  buildExceptions,
  buildWeek,
  diffSchedule,
  mapServerFieldErrors,
  toSchedulePayload,
  validateDraft,
  weekdayName,
  type ExceptionDraft,
  type RuleDraft,
} from "@/components/doctor/availability-draft";

const rule = (weekday: number, startTime = "09:00", endTime = "17:00") => ({
  weekday,
  startTime,
  endTime,
  slotMinutes: 30,
  bufferMinutes: 10,
});

const exception = (id: string, patch: Partial<ExceptionDraft> = {}): ExceptionDraft => ({
  id,
  date: "2026-12-20",
  isClosed: true,
  startTime: "09:00",
  endTime: "17:00",
  note: "",
  ...patch,
});

describe("availability draft: buildWeek", () => {
  it("returns seven disabled rows when the doctor has no rules", () => {
    const week = buildWeek([]);
    expect(week).toHaveLength(7);
    expect(week.every((row) => row.enabled === false)).toBe(true);
    expect(week.map((row) => row.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("enables the stored weekdays and keeps their values", () => {
    const week = buildWeek([rule(0), rule(1, "10:00", "16:00")]);
    expect(week[0]).toMatchObject({ enabled: true, startTime: "09:00", endTime: "17:00" });
    expect(week[1]).toMatchObject({ enabled: true, startTime: "10:00", endTime: "16:00" });
    expect(week[2].enabled).toBe(false);
  });

  it("keeps the first rule when a weekday has more than one", () => {
    const week = buildWeek([rule(3, "08:00", "12:00"), rule(3, "13:00", "18:00")]);
    expect(week[3]).toMatchObject({ startTime: "08:00", endTime: "12:00" });
  });
});

describe("availability draft: validateDraft", () => {
  const enabledWeek = (): RuleDraft[] => buildWeek([rule(1)]);

  it("rejects an empty week", () => {
    const result = validateDraft(buildWeek([]), []);
    expect(result.ok).toBe(false);
    expect(result.errors.form).toBeTruthy();
  });

  it("rejects an end time before the start", () => {
    const week = enabledWeek();
    week[1].endTime = "08:00";
    const result = validateDraft(week, []);
    expect(result.ok).toBe(false);
    expect(result.errors["rules.1.endTime"]).toBeTruthy();
  });

  it("rejects out-of-range slot and buffer values", () => {
    const week = enabledWeek();
    week[1].slotMinutes = 4;
    week[1].bufferMinutes = 500;
    const result = validateDraft(week, []);
    expect(result.errors["rules.1.slotMinutes"]).toBeTruthy();
    expect(result.errors["rules.1.bufferMinutes"]).toBeTruthy();
  });

  it("accepts a valid week", () => {
    expect(validateDraft(enabledWeek(), []).ok).toBe(true);
  });

  it("rejects a malformed or duplicated exception date", () => {
    const duplicated = validateDraft(enabledWeek(), [
      exception("a", { date: "2026-12-20" }),
      exception("b", { date: "2026-12-20" }),
    ]);
    expect(duplicated.errors["exceptions.b.date"]).toBeTruthy();

    const malformed = validateDraft(enabledWeek(), [exception("c", { date: "20-12-2026" })]);
    expect(malformed.errors["exceptions.c.date"]).toBeTruthy();
  });

  it("requires hours for an open exception and bounds the note", () => {
    const result = validateDraft(enabledWeek(), [
      exception("d", { isClosed: false, startTime: "18:00", endTime: "09:00" }),
      exception("e", { date: "2026-12-21", note: "x".repeat(201) }),
    ]);
    expect(result.errors["exceptions.d.endTime"]).toBeTruthy();
    expect(result.errors["exceptions.e.note"]).toBeTruthy();
  });
});

describe("availability draft: toSchedulePayload", () => {
  it("sends only enabled weekdays and maps the sent order", () => {
    const week = buildWeek([rule(2), rule(4)]);
    week[4].enabled = false;
    const payload = toSchedulePayload(week, []);
    expect(payload.rules).toHaveLength(1);
    expect(payload.rules[0].weekday).toBe(2);
    expect(payload.ruleOrder).toEqual([2]);
  });

  it("omits hours for closed exceptions and trims the note", () => {
    const payload = toSchedulePayload(buildWeek([rule(0)]), [
      exception("a", { isClosed: true, note: "  إجازة  " }),
      exception("b", { date: "2026-12-21", isClosed: false, note: "" }),
    ]);
    expect(payload.exceptions[0]).toEqual({
      date: "2026-12-20",
      isClosed: true,
      note: "إجازة",
    });
    expect(payload.exceptions[1]).toMatchObject({
      date: "2026-12-21",
      isClosed: false,
      startTime: "09:00",
      endTime: "17:00",
    });
    expect(payload.exceptions[1].note).toBeUndefined();
    expect(payload.exceptionOrder).toEqual(["a", "b"]);
  });
});

describe("availability draft: diffSchedule", () => {
  it("reports no changes for an untouched draft", () => {
    const current = [rule(0), rule(1)];
    const diff = diffSchedule(
      current,
      [{ date: "2026-12-20", isClosed: true }],
      buildWeek(current),
      buildExceptions([{ date: "2026-12-20", isClosed: true }]),
    );
    expect(diff.hasChanges).toBe(false);
    expect(diff.unchanged).toEqual([0, 1]);
  });

  it("separates added, changed and removed weekdays", () => {
    const current = [rule(0), rule(1)];
    const week = buildWeek(current);
    week[0].endTime = "15:00"; // changed
    week[1].enabled = false; // removed
    week[3].enabled = true; // added
    const diff = diffSchedule(current, [], week, []);
    expect(diff.changed).toEqual([0]);
    expect(diff.removed).toEqual([1]);
    expect(diff.added).toEqual([3]);
    expect(diff.hasChanges).toBe(true);
  });

  it("counts added, removed and edited exceptions", () => {
    const week = buildWeek([rule(0)]);
    const diff = diffSchedule(
      [rule(0)],
      [
        { date: "2026-12-20", isClosed: true },
        { date: "2026-12-22", isClosed: true },
      ],
      week,
      [
        exception("a", { date: "2026-12-20", isClosed: false }),
        exception("b", { date: "2026-12-25", isClosed: true }),
      ],
    );
    expect(diff.exceptionsAdded).toBe(1);
    expect(diff.exceptionsRemoved).toBe(1);
    expect(diff.exceptionsChanged).toBe(true);
  });
});

describe("availability draft: mapServerFieldErrors", () => {
  const order = { ruleOrder: [2, 4], exceptionOrder: ["draft-0"] };

  it("maps rule indices onto weekdays", () => {
    expect(
      mapServerFieldErrors({ "rules.1.startTime": "وقت غير صحيح." }, order),
    ).toEqual({ "rules.4.startTime": "وقت غير صحيح." });
  });

  it("maps exception indices onto draft ids", () => {
    expect(
      mapServerFieldErrors({ "exceptions.0.date": "تاريخ غير صحيح." }, order),
    ).toEqual({ "exceptions.draft-0.date": "تاريخ غير صحيح." });
  });

  it("falls back to a form error when the index is unknown", () => {
    expect(mapServerFieldErrors({ "rules.9.endTime": "خطأ." }, order)).toEqual({
      form: "خطأ.",
    });
    expect(mapServerFieldErrors(undefined, order)).toEqual({});
  });
});

describe("availability draft: weekdayName", () => {
  it("localizes weekday labels without date-fns", () => {
    expect(weekdayName("en", 0)).toBe("Sunday");
    expect(weekdayName("en", 6)).toBe("Saturday");
    expect(weekdayName("ar", 0)).toMatch(/[\u0600-\u06FF]/);
  });
});
