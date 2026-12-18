// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  cookieJar: new Map<string, string>(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = hoisted.cookieJar.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (options: { name: string; value: string }) => {
      hoisted.cookieJar.set(options.name, options.value);
    },
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: hoisted.revalidatePath,
}));

import { bulkReviewPendingAppointmentsAction } from "@/app/_actions/admin";
import { setSessionCookie } from "@/lib/auth/session";
import { loginUser } from "@/lib/auth/store";
import { getRepositories, resetContainer } from "@/lib/container";
import type {
  Appointment,
  SessionUser,
  TimeSlot,
} from "@/lib/domain/types";
import { getAvailability } from "@/lib/services/availability";
import {
  approveAppointment,
  createAppointment,
  type CreateAppointmentInput,
} from "@/lib/services/booking";
import { getStore, resetStore } from "@/lib/store";
import { todayKey } from "@/lib/time";
import { bulkReviewAppointmentsSchema } from "@/lib/validation/schemas";

const patient: SessionUser = {
  id: "u-patient-bulk-test",
  name: "مريض اختبار",
  email: "patient@example.com",
  role: "patient",
  isGuest: false,
};

function inputFor(slot: TimeSlot): CreateAppointmentInput {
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

async function createPending(): Promise<Appointment> {
  const result = await createAppointment(inputFor(await findSlot()), patient);
  if (!result.ok) throw new Error(`booking failed: ${result.error.code}`);
  return result.data;
}

async function signIn(email: string, password: string): Promise<SessionUser> {
  const result = await loginUser(email, password);
  if (!result.ok) throw new Error(`login failed: ${result.code}`);
  await setSessionCookie(result.user);
  return result.user;
}

beforeEach(() => {
  resetStore();
  resetContainer();
  hoisted.cookieJar.clear();
  hoisted.revalidatePath.mockReset();
});

describe("bulkReviewPendingAppointmentsAction — admin Command flow", () => {
  it("approves each pending appointment once, in order, and revalidates", async () => {
    await signIn("admin@demo.com", "admin123");
    const first = await createPending();
    const second = await createPending();

    const result = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [first.id, second.id, first.id],
      decision: "approve",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        results: [
          { appointmentId: first.id, ok: true, status: "confirmed" },
          { appointmentId: second.id, ok: true, status: "confirmed" },
        ],
      },
    });
    const stored = getStore().appointments;
    expect(stored.find((item) => item.id === first.id)?.status).toBe(
      "confirmed",
    );
    expect(stored.find((item) => item.id === second.id)?.status).toBe(
      "confirmed",
    );
    expect(hoisted.revalidatePath).toHaveBeenCalledWith("/admin");
    expect(hoisted.revalidatePath).toHaveBeenCalledWith("/admin/appointments");
    expect(hoisted.revalidatePath).toHaveBeenCalledWith("/appointments");
  });

  it("rejects pending appointments with the validated reason", async () => {
    await signIn("admin@demo.com", "admin123");
    const pending = await createPending();

    const result = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [pending.id],
      decision: "reject",
      reason: "  سبب الرفض  ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        results: [{ appointmentId: pending.id, ok: true, status: "cancelled" }],
      },
    });
    const stored = getStore().appointments.find(
      (item) => item.id === pending.id,
    );
    expect(stored?.status).toBe("cancelled");
    expect(stored?.cancellationReason).toBe("سبب الرفض");
  });

  it("returns per-appointment failures without aborting the batch", async () => {
    const admin = await signIn("admin@demo.com", "admin123");
    const pending = await createPending();
    const alreadyConfirmed = await createPending();
    const approved = await approveAppointment(alreadyConfirmed.id, admin);
    expect(approved.ok).toBe(true);

    const result = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [pending.id, alreadyConfirmed.id, "a-missing"],
      decision: "approve",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        results: [
          { appointmentId: pending.id, ok: true, status: "confirmed" },
          {
            appointmentId: alreadyConfirmed.id,
            ok: false,
            code: "INVALID_TRANSITION",
            message: "الموعد ليس بانتظار الموافقة.",
          },
          {
            appointmentId: "a-missing",
            ok: false,
            code: "NOT_FOUND",
            message: "لم يتم العثور على الموعد.",
          },
        ],
      },
    });
    expect(
      getStore().appointments.find((item) => item.id === pending.id)?.status,
    ).toBe("confirmed");
  });

  it("maps unexpected command errors to UNAVAILABLE without leaking details", async () => {
    await signIn("admin@demo.com", "admin123");
    const pending = await createPending();
    const error = new Error("database credentials leaked");
    const spy = vi
      .spyOn(getRepositories().appointments, "findById")
      .mockRejectedValueOnce(error);

    try {
      const result = await bulkReviewPendingAppointmentsAction({
        appointmentIds: [pending.id],
        decision: "approve",
      });

      expect(result).toEqual({
        ok: true,
        data: {
          results: [
            {
              appointmentId: pending.id,
              ok: false,
              code: "UNAVAILABLE",
              message: "تعذّر تنفيذ الإجراء.",
            },
          ],
        },
      });
      expect(JSON.stringify(result)).not.toContain("database credentials");
      expect(
        getStore().appointments.find((item) => item.id === pending.id)?.status,
      ).toBe("pending");
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects unauthenticated callers", async () => {
    const result = await bulkReviewPendingAppointmentsAction({
      appointmentIds: ["a-1"],
      decision: "approve",
    });

    expect(result).toEqual({
      ok: false,
      error: { code: "UNAUTHENTICATED", message: "يجب تسجيل الدخول." },
    });
    expect(hoisted.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects non-admin callers without changing appointments", async () => {
    const pending = await createPending();
    await signIn("patient@demo.com", "patient123");

    const result = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [pending.id],
      decision: "approve",
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "FORBIDDEN",
        message: "هذا الإجراء متاح للإدارة فقط.",
        fieldErrors: undefined,
      },
    });
    expect(
      getStore().appointments.find((item) => item.id === pending.id)?.status,
    ).toBe("pending");
    expect(hoisted.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects invalid input before executing commands", async () => {
    await signIn("admin@demo.com", "admin123");
    const pending = await createPending();

    const empty = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [],
      decision: "approve",
    });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error.code).toBe("INVALID_INPUT");
      expect(empty.error.fieldErrors?.appointmentIds).toBeDefined();
    }

    const tooMany = await bulkReviewPendingAppointmentsAction({
      appointmentIds: Array.from({ length: 51 }, (_, index) => `a-${index}`),
      decision: "approve",
    });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.error.code).toBe("INVALID_INPUT");
      expect(tooMany.error.fieldErrors?.appointmentIds).toBeDefined();
    }

    const badDecision = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [pending.id],
      decision: "delete" as never,
    });
    expect(badDecision.ok).toBe(false);
    if (!badDecision.ok) {
      expect(badDecision.error.code).toBe("INVALID_INPUT");
      expect(badDecision.error.fieldErrors?.decision).toBeDefined();
    }

    const longReason = await bulkReviewPendingAppointmentsAction({
      appointmentIds: [pending.id],
      decision: "reject",
      reason: "x".repeat(301),
    });
    expect(longReason.ok).toBe(false);
    if (!longReason.ok) {
      expect(longReason.error.code).toBe("INVALID_INPUT");
      expect(longReason.error.fieldErrors?.reason).toBeDefined();
    }

    expect(
      getStore().appointments.find((item) => item.id === pending.id)?.status,
    ).toBe("pending");
    expect(hoisted.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("bulkReviewAppointmentsSchema", () => {
  it("trims and deduplicates appointment ids", () => {
    const parsed = bulkReviewAppointmentsSchema.safeParse({
      appointmentIds: [" a-1 ", "a-1", "a-2"],
      decision: "approve",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.appointmentIds).toEqual(["a-1", "a-2"]);
      expect(parsed.data.reason).toBeUndefined();
    }
  });

  it("rejects empty ids, more than 50 ids, and invalid decisions", () => {
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: [],
        decision: "approve",
      }).success,
    ).toBe(false);
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: ["   "],
        decision: "approve",
      }).success,
    ).toBe(false);
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: Array.from({ length: 51 }, (_, index) => `a-${index}`),
        decision: "reject",
      }).success,
    ).toBe(false);
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: ["a-1"],
        decision: "delete",
      }).success,
    ).toBe(false);
  });

  it("bounds reason length and accepts the max", () => {
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: ["a-1"],
        decision: "reject",
        reason: "x".repeat(300),
      }).success,
    ).toBe(true);
    expect(
      bulkReviewAppointmentsSchema.safeParse({
        appointmentIds: ["a-1"],
        decision: "reject",
        reason: "x".repeat(301),
      }).success,
    ).toBe(false);
  });
});
