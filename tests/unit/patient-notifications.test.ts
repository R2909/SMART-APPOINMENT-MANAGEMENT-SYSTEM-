import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getRepositories, resetContainer } from "@/lib/container";
import type { NotificationRecord } from "@/lib/domain/types";
import {
  PATIENT_NOTIFICATIONS_PAGE_SIZE,
  getPatientNotifications,
  paginatePatientNotifications,
  parseNotificationsPage,
} from "@/lib/services/patient-notifications";
import { resetStore } from "@/lib/store";

const PATIENT_A = "u-patient";
const PATIENT_B = "u-patient-2";

function makeNotification(
  overrides: Partial<NotificationRecord> & { id: string },
): NotificationRecord {
  return {
    appointmentId: "a-seed-0001",
    patientId: PATIENT_A,
    channel: "email",
    recipient: "patient@example.com",
    template: "appointment.confirmed",
    status: "sent",
    createdAt: "2026-12-20T09:00:00.000Z",
    ...overrides,
  };
}

async function seed(...records: NotificationRecord[]): Promise<void> {
  for (const record of records) {
    await getRepositories().notifications.append(record);
  }
}

beforeEach(() => {
  resetStore();
  resetContainer();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getPatientNotifications — patient inbox (#26)", () => {
  it("returns only the patient's own rows (no leak from another patient)", async () => {
    await seed(
      makeNotification({ id: "n-a-1", patientId: PATIENT_A }),
      makeNotification({
        id: "n-b-1",
        patientId: PATIENT_B,
        recipient: "other@example.com",
      }),
      makeNotification({ id: "n-a-2", patientId: PATIENT_A }),
    );

    const rows = await getPatientNotifications(PATIENT_A);
    expect(rows.map((row) => row.id).sort()).toEqual(["n-a-1", "n-a-2"]);
    expect(rows.every((row) => row.patientId === PATIENT_A)).toBe(true);
  });

  it("filters out foreign or ownerless rows even if the adapter returns them", async () => {
    // Defence-in-depth: simulate a misbehaving backend/RLS gap.
    const repo = getRepositories().notifications;
    vi.spyOn(repo, "listByPatient").mockResolvedValue([
      makeNotification({ id: "n-own", patientId: PATIENT_A }),
      makeNotification({ id: "n-foreign", patientId: PATIENT_B }),
      makeNotification({ id: "n-legacy", patientId: undefined }),
    ]);

    const rows = await getPatientNotifications(PATIENT_A);
    expect(rows.map((row) => row.id)).toEqual(["n-own"]);
  });

  it("sorts newest first and stays stable for equal createdAt", async () => {
    await seed(
      makeNotification({
        id: "n-old",
        patientId: PATIENT_A,
        createdAt: "2026-12-01T08:00:00.000Z",
      }),
      makeNotification({
        id: "n-tie-1",
        patientId: PATIENT_A,
        createdAt: "2026-12-15T10:00:00.000Z",
      }),
      makeNotification({
        id: "n-new",
        patientId: PATIENT_A,
        createdAt: "2026-12-25T12:00:00.000Z",
      }),
      makeNotification({
        id: "n-tie-2",
        patientId: PATIENT_A,
        createdAt: "2026-12-15T10:00:00.000Z",
      }),
    );

    // Stability: equal timestamps keep the order the repository returned them
    // in (the static adapter prepends new rows, so tie-2 precedes tie-1).
    const repositoryOrder = (
      await getRepositories().notifications.listByPatient(PATIENT_A)
    )
      .filter((row) => row.createdAt === "2026-12-15T10:00:00.000Z")
      .map((row) => row.id);
    expect(repositoryOrder).toHaveLength(2);

    const rows = await getPatientNotifications(PATIENT_A);
    expect(rows.map((row) => row.id)).toEqual([
      "n-new",
      ...repositoryOrder,
      "n-old",
    ]);
    // Stable result on a second call as well.
    expect((await getPatientNotifications(PATIENT_A)).map((r) => r.id)).toEqual(
      ["n-new", ...repositoryOrder, "n-old"],
    );
  });

  it("keeps failed rows marked as failed (never promoted to sent)", async () => {
    await seed(
      makeNotification({
        id: "n-failed",
        patientId: PATIENT_A,
        status: "failed",
        error: "smtp: secret.patient@example.com rejected",
        attempts: 5,
      }),
    );

    const [row] = await getPatientNotifications(PATIENT_A);
    expect(row.status).toBe("failed");
  });

  it("returns an empty list for a patient with no notifications", async () => {
    await seed(makeNotification({ id: "n-b", patientId: PATIENT_B }));
    expect(await getPatientNotifications(PATIENT_A)).toEqual([]);
  });
});

describe("parseNotificationsPage — ?page= handling", () => {
  it("accepts valid positive integers and array params", () => {
    expect(parseNotificationsPage("2")).toBe(2);
    expect(parseNotificationsPage(["3", "9"])).toBe(3);
  });

  it("falls back to page 1 for missing, negative, zero, or garbage values", () => {
    expect(parseNotificationsPage(undefined)).toBe(1);
    expect(parseNotificationsPage("")).toBe(1);
    expect(parseNotificationsPage("0")).toBe(1);
    expect(parseNotificationsPage("-4")).toBe(1);
    expect(parseNotificationsPage("abc")).toBe(1);
    expect(parseNotificationsPage("2.9")).toBe(2);
  });
});

describe("paginatePatientNotifications — page size 10", () => {
  const records = Array.from({ length: 23 }, (_, index) =>
    makeNotification({
      id: `n-${String(index + 1).padStart(2, "0")}`,
      createdAt: `2026-12-${String(23 - index).padStart(2, "0")}T09:00:00.000Z`,
    }),
  );

  it("uses a page size of 10", () => {
    expect(PATIENT_NOTIFICATIONS_PAGE_SIZE).toBe(10);
    const page = paginatePatientNotifications(records, 1);
    expect(page.items).toHaveLength(10);
    expect(page.from).toBe(1);
    expect(page.to).toBe(10);
    expect(page.total).toBe(23);
    expect(page.totalPages).toBe(3);
  });

  it("returns the last partial page with correct range", () => {
    const page = paginatePatientNotifications(records, 3);
    expect(page.page).toBe(3);
    expect(page.items.map((item) => item.id)).toEqual(["n-21", "n-22", "n-23"]);
    expect(page.from).toBe(21);
    expect(page.to).toBe(23);
  });

  it("clamps too-large, zero, and negative pages into range", () => {
    const tooFar = paginatePatientNotifications(records, 99);
    expect(tooFar.page).toBe(3);
    expect(tooFar.items).toHaveLength(3);

    expect(paginatePatientNotifications(records, 0).page).toBe(1);
    expect(paginatePatientNotifications(records, -7).page).toBe(1);
    expect(paginatePatientNotifications(records, Number.NaN).page).toBe(1);
  });

  it("handles an empty list without throwing", () => {
    const page = paginatePatientNotifications([], 4);
    expect(page).toMatchObject({
      items: [],
      page: 1,
      totalPages: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });
});
