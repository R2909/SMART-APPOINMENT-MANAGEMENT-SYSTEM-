import { beforeEach, describe, expect, it } from "vitest";

import { resetContainer } from "@/lib/container";
import type { SessionUser, TimeSlot } from "@/lib/domain/types";
import { getAvailability } from "@/lib/services/availability";
import {
  approveAppointment,
  cancelAppointment,
  completeAppointment,
  createAppointment,
  markNoShow,
  rejectAppointment,
  rescheduleAppointment,
  type CreateAppointmentInput,
} from "@/lib/services/booking";
import { getStore, resetStore } from "@/lib/store";
import { addDaysKey, todayKey } from "@/lib/time";

function user(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u-patient-test",
    name: "مريض اختبار",
    email: "patient@example.com",
    role: "patient",
    isGuest: false,
    ...overrides,
  };
}

const patient = user();
const admin = user({
  id: "u-admin-test",
  name: "إدارة الاختبار",
  email: "admin@example.com",
  role: "admin",
});
const doctor = user({
  id: "u-doctor-test",
  name: "طبيب الاختبار",
  email: "doctor@example.com",
  role: "doctor",
  doctorId: "d1",
});
const otherDoctor = user({
  id: "u-doctor-other",
  name: "طبيب آخر",
  email: "other@example.com",
  role: "doctor",
  doctorId: "d2",
});

async function findSlot(minHoursAhead = 3): Promise<TimeSlot> {
  const days = await getAvailability("d1", "s1", todayKey(), 21);
  const cutoff = Date.now() + minHoursAhead * 60 * 60 * 1000;
  for (const day of days) {
    const slot = day.slots.find(
      (candidate) =>
        candidate.available && new Date(candidate.startAt).getTime() > cutoff,
    );
    if (slot) return slot;
  }
  throw new Error("No suitable slot in seed");
}

function input(slot: TimeSlot): CreateAppointmentInput {
  return {
    doctorId: "d1",
    serviceId: "s1",
    startAt: slot.startAt,
    sessionType: "in_person",
    genderPreference: "any",
    patientName: "مريض اختبار",
    patientEmail: "patient@example.com",
    patientPhone: "0551111111",
  };
}

async function createBooked(minHoursAhead = 3) {
  const slot = await findSlot(minHoursAhead);
  const result = await createAppointment(input(slot), patient);
  if (!result.ok) throw new Error(`booking failed: ${result.error.code}`);
  return result.data;
}

async function createConfirmed(minHoursAhead = 3) {
  const appointment = await createBooked(minHoursAhead);
  const approved = await approveAppointment(appointment.id, admin);
  if (!approved.ok) throw new Error(`approval failed: ${approved.error.code}`);
  return approved.data;
}

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("booking lifecycle", () => {
  it("creates a pending appointment and publishes audit + notification effects", async () => {
    const appointment = await createBooked();

    expect(appointment.status).toBe("pending");
    expect(getStore().auditEvents).toHaveLength(1);
    expect(getStore().auditEvents[0].type).toBe("appointment.created");
    expect(getStore().notifications.length).toBeGreaterThan(0);
  });

  it("lets an admin approve a pending appointment", async () => {
    const appointment = await createBooked();
    const result = await approveAppointment(appointment.id, admin);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.status).toBe("confirmed");
    expect(getStore().auditEvents[0]?.type).toBe("appointment.approved");
  });

  it("lets an admin reject a pending appointment", async () => {
    const appointment = await createBooked();
    const result = await rejectAppointment(appointment.id, admin);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("cancelled");
      expect(result.data.cancellationReason).toContain("رفض");
    }
  });

  it("lets a patient cancel before the cutoff and frees the slot", async () => {
    const slot = await findSlot(25);
    const created = await createAppointment(input(slot), patient);
    if (!created.ok) throw new Error("booking failed");

    const result = await cancelAppointment(created.data.id, patient);
    expect(result.ok).toBe(true);

    const slots = await getAvailability("d1", "s1", todayKey(), 21);
    const same = slots
      .flatMap((day) => day.slots)
      .find((candidate) => candidate.startAt === slot.startAt);
    expect(same?.available).toBe(true);
  });

  it("lets a patient reschedule into another free slot", async () => {
    const slot = await findSlot(25);
    const created = await createAppointment(input(slot), patient);
    if (!created.ok) throw new Error("booking failed");
    const appointment = created.data;
    const days = await getAvailability("d1", "s1", addDaysKey(todayKey(), 1), 14);
    const target = days
      .flatMap((day) => day.slots)
      .find(
        (slot) =>
          slot.available && new Date(slot.startAt).getTime() > Date.now() + 3 * 60 * 60 * 1000,
      );
    if (!target) throw new Error("no reschedule target");

    const result = await rescheduleAppointment(appointment.id, target.startAt, patient);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("pending");
      expect(result.data.startAt).toBe(target.startAt);
    }
  });

  it("keeps a confirmed appointment confirmed when an admin reschedules it", async () => {
    const appointment = await createConfirmed();
    const target = await findSlot();

    const result = await rescheduleAppointment(
      appointment.id,
      target.startAt,
      admin,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("confirmed");
      expect(result.data.startAt).toBe(target.startAt);
    }
    const stored = getStore().appointments.find(
      (item) => item.id === appointment.id,
    );
    expect(stored?.status).toBe("confirmed");
    expect(getStore().auditEvents[0]?.type).toBe("appointment.rescheduled");
  });

  it("keeps a confirmed appointment confirmed when the owning doctor reschedules it", async () => {
    const appointment = await createConfirmed();
    const target = await findSlot();

    const result = await rescheduleAppointment(
      appointment.id,
      target.startAt,
      doctor,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("confirmed");
      expect(result.data.startAt).toBe(target.startAt);
    }
  });

  it("returns a confirmed appointment to pending when the patient reschedules it", async () => {
    // Patient reschedules are subject to the 24h cutoff, so both the booked
    // appointment and the target must be >25h ahead; `findSlot()` (3h) made
    // this test fail when the next clinic day was less than 24h away
    // (observed 2026-12-22 21:35 Riyadh).
    const appointment = await createConfirmed(25);
    const target = await findSlot(25);

    const result = await rescheduleAppointment(
      appointment.id,
      target.startAt,
      patient,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("pending");
      expect(result.data.startAt).toBe(target.startAt);
    }
  });

  it("keeps a pending appointment pending when an admin reschedules it", async () => {
    const appointment = await createBooked();
    const target = await findSlot();

    const result = await rescheduleAppointment(
      appointment.id,
      target.startAt,
      admin,
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.status).toBe("pending");
  });

  it("keeps a pending appointment pending when the owning doctor reschedules it", async () => {
    const appointment = await createBooked();
    const target = await findSlot();

    const result = await rescheduleAppointment(
      appointment.id,
      target.startAt,
      doctor,
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.status).toBe("pending");
  });

  it("lets the owning doctor complete or mark no-show", async () => {
    const first = await createBooked();
    await approveAppointment(first.id, admin);
    const completed = await completeAppointment(first.id, doctor);
    expect(completed.ok).toBe(true);

    const second = await createBooked();
    await approveAppointment(second.id, admin);
    const noShow = await markNoShow(second.id, doctor);
    expect(noShow.ok).toBe(true);
  });

  it("rejects forbidden role actions", async () => {
    const appointment = await createBooked();

    const patientApprove = await approveAppointment(appointment.id, patient);
    expect(patientApprove.ok).toBe(false);
    if (!patientApprove.ok) expect(patientApprove.error.code).toBe("FORBIDDEN");

    const otherDoctorComplete = await completeAppointment(
      appointment.id,
      otherDoctor,
    );
    expect(otherDoctorComplete.ok).toBe(false);
    if (!otherDoctorComplete.ok) {
      expect(otherDoctorComplete.error.code).toBe("FORBIDDEN");
    }

    const doctorBook = await createAppointment(
      input(await findSlot()),
      doctor,
    );
    expect(doctorBook.ok).toBe(false);
    if (!doctorBook.ok) expect(doctorBook.error.code).toBe("FORBIDDEN");

    const otherDoctorReschedule = await rescheduleAppointment(
      appointment.id,
      (await findSlot()).startAt,
      otherDoctor,
    );
    expect(otherDoctorReschedule.ok).toBe(false);
    if (!otherDoctorReschedule.ok) {
      expect(otherDoctorReschedule.error.code).toBe("FORBIDDEN");
    }
  });

  it("rejects invalid status transitions", async () => {
    const appointment = await createBooked();

    const first = await rejectAppointment(appointment.id, admin);
    expect(first.ok).toBe(true);

    const second = await approveAppointment(appointment.id, admin);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error.code).toBe("INVALID_TRANSITION");
  });
});
