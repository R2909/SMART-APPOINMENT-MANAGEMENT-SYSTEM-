import { beforeEach, describe, expect, it } from "vitest";

import { resetContainer } from "@/lib/container";
import type { NotificationRecord, SessionUser } from "@/lib/domain/types";
import type { ReportFilters } from "@/lib/reports/report-template";
import { REPORT_KINDS, generateAdminReport } from "@/lib/services/reports";
import { getStore, resetStore } from "@/lib/store";
import { addDaysKey, clinicDateToUtc, todayKey } from "@/lib/time";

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

const doctor: SessionUser = {
  id: "u-doctor",
  name: "د. سارة العتيبي",
  email: "doctor@demo.com",
  role: "doctor",
  isGuest: false,
  doctorId: "d1",
};

async function generateOk(
  kind: string,
  filters: ReportFilters = {},
  actor: SessionUser | null = admin,
) {
  const result = await generateAdminReport(kind, filters, actor);
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error.code}`);
  }
  return result.data;
}

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("Admin reports — appointments CSV", () => {
  it("filters by inclusive clinic-local start date and emits appointment fields", async () => {
    const today = todayKey();
    const store = getStore();
    const target = store.appointments.find((item) => item.id === "apt-seed-1");
    if (!target) throw new Error("seed appointment missing");
    // 00:30 Riyadh is still the previous UTC calendar day; the filter must use
    // the clinic timezone, not UTC.
    target.startAt = clinicDateToUtc(today, "00:30").toISOString();
    target.endAt = clinicDateToUtc(today, "01:20").toISOString();

    const report = await generateOk("appointments", { from: today, to: today });

    expect(report.rowCount).toBe(1);
    expect(report.filename).toBe(`appointments-${today}_${today}.csv`);
    expect(report.contentType).toBe("text/csv; charset=utf-8");
    expect(report.csv.startsWith("\uFEFF")).toBe(true);
    expect(report.csv).toContain(
      "id,start_at,end_at,status,patient_name,doctor_name,service_name,session_type\r\n",
    );
    expect(report.csv).toContain("apt-seed-1");
    expect(report.csv).toContain("pending");
    expect(report.csv).toContain("in_person");
    expect(report.csv).not.toContain("apt-seed-2");
    // Admin report exposes appointment fields only, never contact PII.
    expect(report.csv).not.toContain("patient@demo.com");
    expect(report.csv).not.toContain("0550000001");
    expect(report.csv).not.toContain("أشعر بقلق متكرر");
  });

  it("includes all statuses in range and guards formula-like patient names", async () => {
    const today = todayKey();
    const store = getStore();
    const injected = store.appointments.find((item) => item.id === "apt-seed-4");
    if (!injected) throw new Error("seed appointment missing");
    injected.patientName = '=HYPERLINK("http://evil.example")';

    const report = await generateOk("appointments", {
      from: addDaysKey(today, -30),
      to: addDaysKey(today, 30),
    });

    expect(report.rowCount).toBe(store.appointments.length);
    for (const status of ["pending", "confirmed", "completed", "cancelled"]) {
      expect(report.csv).toContain(status);
    }
    expect(report.csv).toContain(
      `"'=HYPERLINK(""http://evil.example"")"`,
    );
    expect(report.csv).not.toContain(",=HYPERLINK");
  });

  it("uses the default last-30-days range ending today", async () => {
    const today = todayKey();
    const report = await generateOk("appointments", {});

    expect(report.filename).toBe(
      `appointments-${addDaysKey(today, -29)}_${today}.csv`,
    );
    // The seed's past appointment (7 days ago) is inside the window while
    // upcoming appointments are after today's inclusive end.
    expect(report.csv).toContain("apt-seed-3");
    expect(report.csv).not.toContain("apt-seed-1");
  });
});

describe("Admin reports — outbox CSV", () => {
  it("filters notifications by createdAt clinic date and guards recipients", async () => {
    const today = todayKey();
    const now = Date.now();
    const recentIso = new Date(now).toISOString();
    const oldIso = new Date(now - 40 * 86_400_000).toISOString();
    const store = getStore();
    const notifications: NotificationRecord[] = [
      {
        id: "n-recent",
        appointmentId: "apt-seed-1",
        channel: "email",
        template: "appointment.pending",
        recipient: "=SUM(A1:A2)",
        status: "sent",
        createdAt: recentIso,
      },
      {
        id: "n-failed",
        appointmentId: "apt-seed-2",
        channel: "sms",
        template: "appointment.confirmed",
        recipient: "0550000002",
        status: "failed",
        error: "carrier down, retry",
        createdAt: recentIso,
      },
      {
        id: "n-old",
        appointmentId: "apt-seed-3",
        channel: "in_app",
        template: "appointment.completed",
        recipient: "u-patient",
        status: "sent",
        createdAt: oldIso,
      },
    ];
    store.notifications.push(...notifications);

    const recent = await generateOk("outbox", {});
    expect(recent.rowCount).toBe(2);
    expect(recent.filename).toBe(
      `outbox-${addDaysKey(today, -29)}_${today}.csv`,
    );
    expect(recent.csv).toContain(
      "id,appointment_id,channel,template,recipient,status,error,created_at\r\n",
    );
    expect(recent.csv).toContain(
      "email,appointment.pending,'=SUM(A1:A2),sent",
    );
    expect(recent.csv).not.toContain(",=SUM(");
    expect(recent.csv).toContain('"carrier down, retry"');
    expect(recent.csv).not.toContain("n-old");

    const all = await generateOk("outbox", {
      from: addDaysKey(today, -45),
      to: today,
    });
    expect(all.rowCount).toBe(3);
    expect(all.csv).toContain("n-old");
  });
});

describe("Admin reports — authorization, kinds, and filters", () => {
  it("exposes the supported report kinds", () => {
    expect(REPORT_KINDS).toEqual(["appointments", "outbox"]);
  });

  it("rejects unauthenticated and non-admin actors before touching reports", async () => {
    const unauthenticated = await generateAdminReport(
      "appointments",
      {},
      null,
    );
    expect(unauthenticated.ok).toBe(false);
    if (!unauthenticated.ok) {
      expect(unauthenticated.error.code).toBe("UNAUTHENTICATED");
      expect(unauthenticated.error.message).toMatch(/[\u0600-\u06FF]/);
    }

    for (const actor of [patient, doctor]) {
      const forbidden = await generateAdminReport("appointments", {}, actor);
      expect(forbidden.ok).toBe(false);
      if (!forbidden.ok) {
        expect(forbidden.error.code).toBe("FORBIDDEN");
        expect(forbidden.error.message).toMatch(/[\u0600-\u06FF]/);
      }
    }

    // Authorization precedes kind probing.
    const probe = await generateAdminReport("unknown-kind", {}, null);
    expect(probe.ok).toBe(false);
    if (!probe.ok) expect(probe.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects unknown report kinds for admins", async () => {
    const result = await generateAdminReport("users", {}, admin);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NOT_FOUND");
      expect(result.error.message).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("maps invalid date filters to INVALID_INPUT without raw errors", async () => {
    for (const filters of [
      { from: "2026-12-10", to: "2026-12-01" },
      { from: "not-a-date" },
      { to: "2026-02-30" },
    ] satisfies ReportFilters[]) {
      for (const kind of REPORT_KINDS) {
        const result = await generateAdminReport(kind, filters, admin);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe("INVALID_INPUT");
          expect(result.error.message).not.toContain("from");
          expect(result.error.message).toMatch(/[\u0600-\u06FF]/);
        }
      }
    }
  });

  it("never includes a CSV body on failures", async () => {
    const result = await generateAdminReport("appointments", {}, patient);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("id,start_at");
  });
});
