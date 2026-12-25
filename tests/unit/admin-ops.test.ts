import { beforeEach, describe, expect, it } from "vitest";

import { resetContainer } from "@/lib/container";
import type { AuditEvent, SessionUser } from "@/lib/domain/types";
import { toggleDoctorActive } from "@/lib/services/admin";
import {
  filterAuditEvents,
  parseAuditFilter,
} from "@/lib/services/audit-log";
import { getDoctor } from "@/lib/services/catalog";
import { getStore, resetStore } from "@/lib/store";

const admin: SessionUser = {
  id: "u-admin",
  name: "أحمد المدير",
  email: "admin@demo.com",
  role: "admin",
  isGuest: false,
};
const patient: SessionUser = {
  id: "u-patient",
  name: "ليان العتيبي",
  email: "patient@demo.com",
  role: "patient",
  isGuest: false,
};

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("admin deactivation guard (#13 / A7)", () => {
  it("blocks deactivating a doctor with future pending/confirmed appointments and returns their ids", async () => {
    const result = await toggleDoctorActive(admin, "d1", false);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("DEACTIVATION_BLOCKED");
      expect(result.error.conflictingIds).toContain("apt-seed-1");
    }
    expect((await getDoctor("d1"))?.isActive).toBe(true);
  });

  it("allows deactivation once the conflicting appointments are cancelled", async () => {
    const appointment = getStore().appointments.find(
      (item) => item.id === "apt-seed-1",
    )!;
    appointment.status = "cancelled";

    const result = await toggleDoctorActive(admin, "d1", false);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.isActive).toBe(false);
    expect((await getDoctor("d1"))?.isActive).toBe(false);
  });

  it("rejects non-admin callers", async () => {
    const result = await toggleDoctorActive(patient, "d1", false);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("FORBIDDEN");
  });

  it("reports NOT_FOUND for an unknown doctor", async () => {
    const result = await toggleDoctorActive(admin, "d-unknown", false);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("NOT_FOUND");
  });
});

describe("admin audit filters (#13 / A1)", () => {
  const events: AuditEvent[] = [
    {
      id: "e1",
      appointmentId: "a1",
      type: "appointment.approved",
      actorId: "u-admin",
      actorName: "أحمد المدير",
      summary: "تم تأكيد الموعد بعد المراجعة.",
      createdAt: "2026-12-20T08:00:00.000Z",
    },
    {
      id: "e2",
      appointmentId: "a2",
      type: "appointment.cancelled",
      actorId: "u-patient",
      actorName: "ليان العتيبي",
      summary: "تم إلغاء الموعد.",
      createdAt: "2026-12-22T08:00:00.000Z",
    },
  ];

  it("parses valid filters, drops unknown types and swaps reversed dates", () => {
    expect(parseAuditFilter({})).toEqual({});
    expect(
      parseAuditFilter({
        type: "appointment.cancelled",
        actor: "  ليان ",
        from: "2026-12-23",
        to: "2026-12-20",
      }),
    ).toEqual({
      type: "appointment.cancelled",
      actor: "ليان",
      from: "2026-12-20",
      to: "2026-12-23",
    });
    expect(parseAuditFilter({ type: "unknown", from: "bad" })).toEqual({});
  });

  it("filters by type, actor and inclusive clinic-local date range", () => {
    expect(filterAuditEvents(events, { type: "appointment.cancelled" }).map((e) => e.id)).toEqual(["e2"]);
    expect(filterAuditEvents(events, { actor: "أحمد" }).map((e) => e.id)).toEqual(["e1"]);
    expect(filterAuditEvents(events, { actor: "u-patient" }).map((e) => e.id)).toEqual(["e2"]);
    expect(
      filterAuditEvents(events, { from: "2026-12-20", to: "2026-12-21" }).map((e) => e.id),
    ).toEqual(["e1"]);
    expect(filterAuditEvents(events, { from: "2026-12-23" })).toEqual([]);
  });
});
