import { beforeEach, describe, expect, it } from "vitest";

import {
  holdsSlot,
  isPendingHoldStale,
  mintPendingExpiry,
} from "@/lib/domain/appointment-expiry";
import { isCronAuthorized } from "@/lib/auth/cron";
import { createStaticAppointmentRepository } from "@/lib/repositories/static/appointment.repository";
import { toAppointment } from "@/lib/repositories/supabase/mappers";
import { resetStore } from "@/lib/store";
import { makeAppointment } from "../helpers/fixtures";

/**
 * Issue #38 backend slice: pending holds must expire.
 *
 * - mappers carry `expires_at` / `expired_at` (round trip from the DB row),
 * - the static adapter mints a hold, stops a stale hold from blocking, and
 *   sweeps stale holds deterministically,
 * - the cron bearer predicate is exact and fails closed.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Start/end far enough in the future that the test stays deterministic. */
function futureRange(offsetMs = 7 * DAY_MS): {
  startAt: string;
  endAt: string;
} {
  const start = new Date(Date.now() + offsetMs);
  return {
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + 50 * 60_000).toISOString(),
  };
}

function pastIso(offsetMs = HOUR_MS): string {
  return new Date(Date.now() - offsetMs).toISOString();
}

beforeEach(() => {
  resetStore();
});

describe("toAppointment — expiry fields (issue #38)", () => {
  it("maps expires_at and expired_at onto the domain", () => {
    const appointment = toAppointment({
      id: "a-1",
      expires_at: "2026-12-11T10:00:00.000Z",
      expired_at: "2026-12-12T10:00:00.000Z",
    });

    expect(appointment.expiresAt).toBe("2026-12-11T10:00:00.000Z");
    expect(appointment.expiredAt).toBe("2026-12-12T10:00:00.000Z");
  });

  it("keeps both fields optional for rows written before 0010", () => {
    const appointment = toAppointment({
      id: "a-legacy",
      expires_at: null,
      expired_at: null,
    });

    expect(appointment).not.toHaveProperty("expiresAt");
    expect(appointment).not.toHaveProperty("expiredAt");
  });
});

describe("pending expiry rules", () => {
  it("mints a deadline clamped to the start time", () => {
    const startAt = new Date(Date.now() + 2 * DAY_MS).toISOString();
    const deadline = mintPendingExpiry(startAt, new Date());

    expect(deadline).toBe(startAt);
  });

  it("prints the 48h TTL when the start is further out than the TTL", () => {
    const now = new Date("2026-12-12T00:00:00.000Z");
    const startAt = "2026-12-20T00:00:00.000Z";

    expect(mintPendingExpiry(startAt, now)).toBe("2026-12-14T00:00:00.000Z");
  });

  it("does not mint a deadline for a past start (legacy fixtures stay blocking)", () => {
    expect(
      mintPendingExpiry("2026-12-01T07:00:00.000Z", new Date("2026-12-12T00:00:00.000Z")),
    ).toBeUndefined();
  });

  it("treats only elapsed pending holds as stale", () => {
    const now = new Date("2026-12-12T00:00:00.000Z");

    expect(
      isPendingHoldStale({ status: "pending", expiresAt: "2026-12-11T00:00:00.000Z" }, now),
    ).toBe(true);
    expect(
      isPendingHoldStale({ status: "pending", expiresAt: "2026-12-13T00:00:00.000Z" }, now),
    ).toBe(false);
    // Rows without a hold (confirmed/legacy) keep their existing behaviour.
    expect(isPendingHoldStale({ status: "confirmed" }, now)).toBe(false);

    expect(
      holdsSlot({ status: "pending", expiresAt: "2026-12-11T00:00:00.000Z" }, now),
    ).toBe(false);
    expect(holdsSlot({ status: "pending" }, now)).toBe(true);
  });
});

describe("static adapter — sweep parity with 0010", () => {
  it("mints a hold for a new future pending booking", async () => {
    const repository = createStaticAppointmentRepository();
    const created = await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-mint",
        doctorId: "d-mint",
        ...futureRange(),
      }),
    });

    expect(created.type).toBe("created");
    if (created.type !== "created") throw new Error("fixture failed");

    const { expiresAt, startAt } = created.appointment;
    expect(expiresAt).toBeDefined();
    expect(Date.parse(expiresAt as string)).toBeLessThanOrEqual(Date.parse(startAt));
    expect(Date.parse(expiresAt as string)).toBeGreaterThan(Date.now());
  });

  it("sweeps a stale pending hold and frees the slot", async () => {
    const repository = createStaticAppointmentRepository();
    const range = futureRange();

    await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-stale",
        doctorId: "d-sweep",
        ...range,
        expiresAt: pastIso(),
      }),
    });

    // Not swept yet, but a stale hold must already be invisible/inert.
    expect(await repository.listActiveByDoctor("d-sweep")).toHaveLength(0);

    expect(await repository.expireStalePending(10)).toBe(1);

    const swept = await repository.findById("a-stale");
    expect(swept?.status).toBe("cancelled");
    expect(swept?.cancellationReason).toBe("EXPIRED");
    expect(swept?.expiredAt).toEqual(expect.any(String));
    expect(swept?.expiresAt).toBeUndefined();
    expect(swept?.version).toBe(2);

    // Idempotent: the cancelled row leaves the candidate set.
    expect(await repository.expireStalePending(10)).toBe(0);

    // The freed range is bookable again.
    const replacement = await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-replacement",
        doctorId: "d-sweep",
        patientId: "u-patient-2",
        ...range,
      }),
    });
    expect(replacement.type).toBe("created");
  });

  it("keeps a fresh pending hold blocking and unswept", async () => {
    const repository = createStaticAppointmentRepository();
    const range = futureRange();
    const freshExpiry = new Date(Date.now() + HOUR_MS).toISOString();

    const created = await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-fresh",
        doctorId: "d-fresh",
        ...range,
        expiresAt: freshExpiry,
      }),
    });
    expect(created.type).toBe("created");

    expect(await repository.listActiveByDoctor("d-fresh")).toHaveLength(1);
    expect(await repository.expireStalePending(10)).toBe(0);

    const overlapping = await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-fresh-2",
        doctorId: "d-fresh",
        patientId: "u-patient-2",
        ...range,
      }),
    });
    expect(overlapping).toEqual({ type: "conflict", code: "SLOT_TAKEN" });
  });

  it("does not return an unswept stale pending row as active", async () => {
    const repository = createStaticAppointmentRepository();
    const range = futureRange();

    await repository.createIfSlotFree({
      appointment: makeAppointment({
        id: "a-ghost",
        doctorId: "d-ghost",
        ...range,
        expiresAt: pastIso(DAY_MS),
      }),
    });

    expect(await repository.listByDoctor("d-ghost")).toHaveLength(1);
    expect(await repository.listActiveByDoctor("d-ghost")).toHaveLength(0);
  });
});

describe("isCronAuthorized", () => {
  const secret = "test-cron-secret-value-1234567890";

  it("accepts the exact bearer token", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  });

  it.each([
    ["missing header", null, secret],
    ["wrong scheme", `Basic ${secret}`, secret],
    ["wrong token, same length", `Bearer ${"x".repeat(secret.length)}`, secret],
    ["wrong token, shorter", "Bearer short", secret],
    ["empty token", "Bearer ", secret],
    ["blank configured secret", `Bearer ${secret}`, ""],
    ["unset configured secret", `Bearer ${secret}`, undefined],
  ])("denies %s", (_label, header, configured) => {
    expect(isCronAuthorized(header, configured)).toBe(false);
  });
});
