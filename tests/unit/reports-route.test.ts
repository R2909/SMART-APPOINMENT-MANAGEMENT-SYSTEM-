import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(),
}));

import { GET } from "@/app/api/admin/reports/[report]/route";
import { getSession } from "@/lib/auth/session";
import { resetContainer } from "@/lib/container";
import type { SessionUser } from "@/lib/domain/types";
import { resetStore } from "@/lib/store";
import { addDaysKey, todayKey } from "@/lib/time";

const mockedGetSession = vi.mocked(getSession);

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

function callRoute(report: string, query = "") {
  return GET(
    new Request(`http://localhost/api/admin/reports/${report}${query}`),
    { params: Promise.resolve({ report }) },
  );
}

beforeEach(() => {
  resetStore();
  resetContainer();
  mockedGetSession.mockReset();
});

describe("GET /api/admin/reports/[report]", () => {
  it("returns an authenticated admin CSV download with safe headers", async () => {
    mockedGetSession.mockResolvedValue(admin);
    const today = todayKey();
    const from = addDaysKey(today, -10);
    const response = await callRoute(
      "appointments",
      `?from=${from}&to=${today}`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="appointments-${from}_${today}.csv"`,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");

    const body = await response.arrayBuffer();
    const bytes = new Uint8Array(body);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder("utf-8").decode(bytes);
    expect(text).toContain(
      "id,start_at,end_at,status,patient_name,doctor_name,service_name,session_type\r\n",
    );
  });

  it("supports the outbox report and rejects invalid ranges with 400", async () => {
    mockedGetSession.mockResolvedValue(admin);
    const today = todayKey();
    const from = addDaysKey(today, -5);
    const ok = await callRoute("outbox", `?from=${from}&to=${today}`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toContain(
      `filename="outbox-${from}_${today}.csv"`,
    );

    const bad = await callRoute(
      "outbox",
      `?from=${today}&to=${addDaysKey(today, -5)}`,
    );
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "INVALID_INPUT" });
  });

  it("serves the catalog report as a CSV attachment for admins", async () => {
    mockedGetSession.mockResolvedValue(admin);
    const today = todayKey();
    const response = await callRoute(
      "catalog",
      `?from=${addDaysKey(today, -10)}&to=${today}`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="catalog-${today}.csv"`,
    );
    const text = await response.text();
    expect(text).toContain(
      "level,kind,id,name,parent_id,is_active,doctors,service_offers,active_service_offers,total_duration_min\r\n",
    );
    expect(text).toContain("department,dep1");
  });

  it("returns 403 for non-admin catalog report callers", async () => {
    mockedGetSession.mockResolvedValue(patient);
    const response = await callRoute("catalog");
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "FORBIDDEN" });
  });

  it("returns 401 for unauthenticated callers", async () => {
    mockedGetSession.mockResolvedValue(null);
    const response = await callRoute("appointments");
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "UNAUTHENTICATED" });
  });

  it("returns 403 for non-admin callers without leaking CSV data", async () => {
    mockedGetSession.mockResolvedValue(patient);
    const response = await callRoute("appointments");
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "FORBIDDEN" });
  });

  it("returns 404 for unknown reports", async () => {
    mockedGetSession.mockResolvedValue(admin);
    const response = await callRoute("unknown");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "NOT_FOUND" });
  });
});
