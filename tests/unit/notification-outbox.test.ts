import { beforeEach, describe, expect, it, vi } from "vitest";

import { toNotificationRecord } from "@/lib/repositories/supabase/mappers";

/**
 * H6: the outbox row must carry the patient's identity through both directions.
 *
 * The mapper is a pure function, so it is tested directly. The repository is
 * tested against a stubbed Supabase client: the insert payload is the contract
 * the RLS policy on `notifications` (0005_rls.sql) depends on.
 */

const insertMock = vi.fn();
const orderMock = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ insert: insertMock }),
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        order: orderMock,
      }),
    }),
  }),
}));

const { createSupabaseNotificationRepository } = await import(
  "@/lib/repositories/supabase/notification.repository"
);

const ROW = {
  id: "n-1",
  appointment_id: "a-1",
  patient_id: "p-1",
  channel: "email",
  recipient: "patient@example.com",
  template: "appointment.approved",
  status: "sent",
  error: null,
  created_at: "2026-12-11T09:00:00.000Z",
};

beforeEach(() => {
  insertMock.mockReset().mockResolvedValue({ error: null });
  orderMock.mockReset().mockResolvedValue({ data: [ROW], error: null });
});

describe("toNotificationRecord (H6)", () => {
  it("maps patient_id onto patientId", () => {
    expect(toNotificationRecord(ROW).patientId).toBe("p-1");
  });

  it("keeps patientId optional for legacy rows without patient_id", () => {
    const legacy = { ...ROW, patient_id: null };

    const record = toNotificationRecord(legacy);

    expect(record.patientId).toBeUndefined();
    expect("patientId" in record).toBe(false);
    expect(record.appointmentId).toBe("a-1");
  });
});

describe("supabase notification repository (H6)", () => {
  it("persists patient_id in the outbox insert", async () => {
    const repository = createSupabaseNotificationRepository();

    await repository.append({
      id: "n-1",
      appointmentId: "a-1",
      patientId: "p-1",
      channel: "email",
      recipient: "patient@example.com",
      template: "appointment.approved",
      status: "sent",
      createdAt: "2026-12-11T09:00:00.000Z",
    });

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0]).toMatchObject({
      appointment_id: "a-1",
      patient_id: "p-1",
    });
  });

  it("writes null (not undefined) when the record has no patient", async () => {
    const repository = createSupabaseNotificationRepository();

    await repository.append({
      id: "n-2",
      appointmentId: "a-2",
      channel: "sms",
      recipient: "+966500000000",
      template: "appointment.created",
      status: "failed",
      createdAt: "2026-12-11T09:00:00.000Z",
    });

    expect(insertMock.mock.calls[0][0]).toMatchObject({
      appointment_id: "a-2",
      patient_id: null,
    });
  });

  it("reads patientId back when listing the outbox", async () => {
    const repository = createSupabaseNotificationRepository();

    const [record] = await repository.list();

    expect(record.patientId).toBe("p-1");
  });
});
