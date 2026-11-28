import { beforeEach, describe, expect, it } from "vitest";

import type { SessionUser, TimeSlot } from "@/lib/domain/types";
import { getAvailability } from "@/lib/services/availability";
import { cancelAppointment, createAppointment } from "@/lib/services/booking";
import { getStore, resetStore } from "@/lib/store";
import { todayKey } from "@/lib/time";

function patient(id = "u-patient"): SessionUser {
  return {
    id,
    name: "مريض اختبار",
    email: "test@example.com",
    role: "patient",
    isGuest: false,
  };
}

async function availableDayWith(count = 1) {
  const days = await getAvailability("d1", "s1", todayKey(), 21);
  const day = days.find(
    (candidate) =>
      candidate.slots.filter((slot) => slot.available).length >= count,
  );
  if (!day) throw new Error("No available day in seed");
  return day;
}

function baseInput(slot: TimeSlot, overrides: Record<string, unknown> = {}) {
  return {
    doctorId: "d1",
    serviceId: "s1",
    startAt: slot.startAt,
    sessionType: "in_person" as const,
    genderPreference: "any" as const,
    patientName: "مريض اختبار",
    patientEmail: "test@example.com",
    patientPhone: "0551111111",
    ...overrides,
  };
}

beforeEach(() => {
  resetStore();
});

describe("booking invariants", () => {
  it("rejects an overlapping booking for the same doctor", async () => {
    const slot = (await availableDayWith(1)).slots.find(
      (item) => item.available,
    );
    if (!slot) throw new Error("no slot");

    const first = await createAppointment(baseInput(slot), patient());
    expect(first.ok).toBe(true);

    const second = await createAppointment(
      baseInput(slot, {
        patientName: "مريض آخر",
        patientEmail: "other@example.com",
        patientPhone: "0552222222",
      }),
      patient("u-patient-2"),
    );

    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error.code).toBe("SLOT_TAKEN");
  });

  it("only accepts exact generated slots", async () => {
    const slot = (await availableDayWith(1)).slots.find(
      (item) => item.available,
    );
    if (!slot) throw new Error("no slot");

    const offGrid = new Date(Date.parse(slot.startAt) + 7 * 60_000).toISOString();
    const result = await createAppointment(
      baseInput(slot, { startAt: offGrid }),
      patient(),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("OUTSIDE_AVAILABILITY");
    }
  });

  it("replays the same idempotency key and rejects a reused key with a different payload", async () => {
    const day = await availableDayWith(2);
    const [firstSlot, secondSlot] = day.slots.filter((slot) => slot.available);
    const key = "idem-test-key-0001";

    const first = await createAppointment(
      baseInput(firstSlot, { idempotencyKey: key }),
      patient(),
    );
    expect(first.ok).toBe(true);

    const replay = await createAppointment(
      baseInput(firstSlot, { idempotencyKey: key }),
      patient(),
    );
    expect(replay.ok).toBe(true);
    if (first.ok && replay.ok) {
      expect(replay.data.id).toBe(first.data.id);
    }
    expect(
      getStore().appointments.filter(
        (appointment) =>
          appointment.patientId === "u-patient" &&
          appointment.idempotencyKey === key,
      ),
    ).toHaveLength(1);

    const reused = await createAppointment(
      baseInput(secondSlot, { idempotencyKey: key }),
      patient(),
    );
    expect(reused.ok).toBe(false);
    if (!reused.ok) expect(reused.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("blocks patient cancellation inside the 24h cutoff", async () => {
    const appointment = getStore().appointments.find(
      (item) => item.status === "confirmed",
    );
    if (!appointment) throw new Error("no confirmed seed appointment");

    appointment.startAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    appointment.endAt = new Date(Date.now() + 2.8 * 60 * 60 * 1000).toISOString();

    const result = await cancelAppointment(
      appointment.id,
      patient(appointment.patientId),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("CUTOFF_PASSED");
    expect(
      getStore().appointments.find((item) => item.id === appointment.id)?.status,
    ).toBe("confirmed");
  });

  it("treats a repeated cancellation as an idempotent no-op", async () => {
    const appointment = getStore().appointments.find(
      (item) => item.status === "confirmed",
    );
    if (!appointment) throw new Error("no confirmed seed appointment");

    const first = await cancelAppointment(
      appointment.id,
      patient(appointment.patientId),
    );
    expect(first.ok).toBe(true);

    const auditCount = getStore().auditEvents.length;
    const second = await cancelAppointment(
      appointment.id,
      patient(appointment.patientId),
    );

    expect(second.ok).toBe(true);
    expect(getStore().auditEvents.length).toBe(auditCount);
  });
});
