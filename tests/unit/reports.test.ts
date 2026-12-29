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

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

function parseReportRows(csv: string): Record<string, string>[] {
  const lines = csv
    .replace(/^\uFEFF/, "")
    .split("\r\n")
    .filter((line) => line.length > 0);
  const [headerLine, ...dataLines] = lines;
  if (!headerLine) return [];
  const headers = splitCsvLine(headerLine);
  return dataLines.map((line) => {
    const cells = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = cells[index] ?? "";
    });
    return row;
  });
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

describe("Admin reports — catalog CSV", () => {
  const CATALOG_HEADER =
    "level,kind,id,name,parent_id,is_active,doctors,service_offers,active_service_offers,total_duration_min";

  function expectedCatalogNodeCount(): number {
    const store = getStore();
    const departmentIds = new Set(store.departments.map((item) => item.id));
    const serviceIds = new Set(store.services.map((item) => item.id));
    const doctorIds = new Set(
      store.doctors
        .filter((doctor) => departmentIds.has(doctor.departmentId))
        .map((doctor) => doctor.id),
    );
    const linkKeys = new Set(
      store.doctorServices
        .filter(
          (link) =>
            doctorIds.has(link.doctorId) && serviceIds.has(link.serviceId),
        )
        .map((link) => `${link.doctorId}:${link.serviceId}`),
    );
    return store.departments.length + doctorIds.size + linkKeys.size;
  }

  it("emits a depth-first catalog CSV with header, known seed rows, and rollups", async () => {
    const today = todayKey();
    const report = await generateOk("catalog", {});

    expect(report.filename).toBe(`catalog-${today}.csv`);
    expect(report.contentType).toBe("text/csv; charset=utf-8");
    expect(report.csv.startsWith("\uFEFF")).toBe(true);
    expect(report.csv).toContain(`${CATALOG_HEADER}\r\n`);
    expect(report.rowCount).toBe(expectedCatalogNodeCount());
    expect(report.rowCount).toBeGreaterThan(0);

    const rows = parseReportRows(report.csv);
    expect(rows).toHaveLength(report.rowCount);
    expect(rows.some((row) => row.kind === "department")).toBe(true);
    expect(rows.some((row) => row.kind === "doctor")).toBe(true);
    expect(rows.some((row) => row.kind === "service")).toBe(true);

    const dep1 = rows.find(
      (row) => row.kind === "department" && row.id === "dep1",
    );
    expect(dep1).toEqual({
      level: "0",
      kind: "department",
      id: "dep1",
      name: "القلق والاضطرابات المرتبطة به",
      parent_id: "",
      is_active: "true",
      doctors: "2",
      service_offers: "6",
      active_service_offers: "6",
      total_duration_min: "320",
    });

    const d1 = rows.find((row) => row.kind === "doctor" && row.id === "d1");
    expect(d1?.level).toBe("1");
    expect(d1?.parent_id).toBe("dep1");
    expect(d1?.doctors).toBe("1");
    expect(d1?.service_offers).toBe("3");
    expect(d1?.active_service_offers).toBe("3");
    expect(d1?.total_duration_min).toBe("130");

    const s1 = rows.find(
      (row) =>
        row.kind === "service" && row.id === "s1" && row.parent_id === "d1",
    );
    expect(s1?.level).toBe("2");
    expect(s1?.service_offers).toBe("1");
    expect(s1?.active_service_offers).toBe("1");
    expect(s1?.total_duration_min).toBe("50");
  });

  it("rolls department and doctor rows up from their child rows", async () => {
    const report = await generateOk("catalog", {});
    const rows = parseReportRows(report.csv);

    const childrenByParent = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      if (!row.parent_id) continue;
      const list = childrenByParent.get(row.parent_id) ?? [];
      list.push(row);
      childrenByParent.set(row.parent_id, list);
    }

    const departments = rows.filter((row) => row.kind === "department");
    expect(departments).toHaveLength(getStore().departments.length);
    for (const department of departments) {
      expect(department.level).toBe("0");
      expect(department.parent_id).toBe("");
      const children = childrenByParent.get(department.id) ?? [];
      expect(children.every((child) => child.kind === "doctor")).toBe(true);
      expect(Number(department.doctors)).toBe(
        children.reduce((sum, child) => sum + Number(child.doctors), 0),
      );
      expect(Number(department.service_offers)).toBe(
        children.reduce((sum, child) => sum + Number(child.service_offers), 0),
      );
      expect(Number(department.active_service_offers)).toBe(
        children.reduce(
          (sum, child) => sum + Number(child.active_service_offers),
          0,
        ),
      );
      expect(Number(department.total_duration_min)).toBe(
        children.reduce(
          (sum, child) => sum + Number(child.total_duration_min),
          0,
        ),
      );
    }

    const doctors = rows.filter((row) => row.kind === "doctor");
    for (const doctor of doctors) {
      expect(doctor.level).toBe("1");
      expect(doctor.doctors).toBe("1");
      const leaves = childrenByParent.get(doctor.id) ?? [];
      expect(leaves.every((leaf) => leaf.kind === "service")).toBe(true);
      expect(Number(doctor.service_offers)).toBe(leaves.length);
      expect(Number(doctor.active_service_offers)).toBe(
        leaves.filter((leaf) => leaf.is_active === "true").length,
      );
      expect(Number(doctor.total_duration_min)).toBe(
        leaves.reduce(
          (sum, leaf) => sum + Number(leaf.total_duration_min),
          0,
        ),
      );
    }
  });

  it("is not filtered by the date range and stamps the snapshot end date", async () => {
    const full = await generateOk("catalog", {
      from: "2026-01-01",
      to: "2026-12-31",
    });
    const narrow = await generateOk("catalog", {
      from: "2020-01-01",
      to: "2020-01-02",
    });

    expect(narrow.rowCount).toBe(full.rowCount);
    expect(narrow.csv).toBe(full.csv);
    expect(narrow.filename).toBe("catalog-2020-01-02.csv");
    expect(full.filename).toBe("catalog-2026-12-31.csv");
  });

  it("includes inactive doctors and services with is_active=false", async () => {
    const store = getStore();
    const doctor = store.doctors.find((item) => item.id === "d2");
    const service = store.services.find((item) => item.id === "s3");
    if (!doctor || !service) throw new Error("seed records missing");
    doctor.isActive = false;
    service.isActive = false;

    const report = await generateOk("catalog", {});
    const rows = parseReportRows(report.csv);

    const doctorRow = rows.find(
      (row) => row.kind === "doctor" && row.id === "d2",
    );
    expect(doctorRow?.is_active).toBe("false");
    const serviceRow = rows.find(
      (row) => row.kind === "service" && row.id === "s3",
    );
    expect(serviceRow?.is_active).toBe("false");
    expect(serviceRow?.active_service_offers).toBe("0");

    // d3 offers s2 (active), s3 (inactive), s4 (active).
    const d3 = rows.find((row) => row.kind === "doctor" && row.id === "d3");
    expect(d3?.service_offers).toBe("3");
    expect(d3?.active_service_offers).toBe("2");
    const dep3 = rows.find(
      (row) => row.kind === "department" && row.id === "dep3",
    );
    expect(dep3?.service_offers).toBe("3");
    expect(dep3?.active_service_offers).toBe("2");

    // Inactive doctor d2 is still present and counted in dep1's rollup.
    const dep1 = rows.find(
      (row) => row.kind === "department" && row.id === "dep1",
    );
    expect(dep1?.doctors).toBe("2");
    expect(dep1?.service_offers).toBe("6");
  });

  it("rejects non-admin actors and unauthenticated callers", async () => {
    for (const actor of [patient, doctor]) {
      const forbidden = await generateAdminReport("catalog", {}, actor);
      expect(forbidden.ok).toBe(false);
      if (!forbidden.ok) {
        expect(forbidden.error.code).toBe("FORBIDDEN");
      }
    }
    const unauthenticated = await generateAdminReport("catalog", {}, null);
    expect(unauthenticated.ok).toBe(false);
    if (!unauthenticated.ok) {
      expect(unauthenticated.error.code).toBe("UNAUTHENTICATED");
    }
  });
});

describe("Admin reports — authorization, kinds, and filters", () => {
  it("exposes the supported report kinds", () => {
    expect(REPORT_KINDS).toEqual(["appointments", "outbox", "catalog"]);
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
