import { beforeEach, describe, expect, it } from "vitest";

import { createStaticAppointmentRepository } from "@/lib/repositories/static/appointment.repository";
import type {
  CreateAppointmentCommand,
  CreateAppointmentOutcome,
} from "@/lib/repositories/ports";
import { getStore, resetStore } from "@/lib/store";
import { makeAppointment } from "../helpers/fixtures";

/**
 * Concurrency contract for `AppointmentRepository.createIfSlotFree`.
 *
 * The documented invariant is "at most one active appointment per doctor/overlap".
 * The sequential suites (tests/contract/appointment-repository.test.ts) prove the
 * check itself; these tests pin the narrower property that no `await` occurs
 * between the overlap check and the insert — firing the writes without awaiting
 * recreates a double-submit, two tabs, or a retry storm. They fail if an `await`
 * is introduced into that critical section.
 *
 * They do NOT exercise `withStoreLock`: bypassing the lock alone still passes
 * because the critical section is synchronous (see the QA sensitivity notes).
 * The queue itself needs `tests/unit/store-lock.test.ts` in a future QA slot.
 * Which caller wins is unspecified and intentionally not asserted; only the
 * counts are. No timers, no sleeps, no network.
 */

const SLOT = {
  startAt: "2026-12-01T07:00:00.000Z",
  endAt: "2026-12-01T07:50:00.000Z",
};

const RACERS = 10;

function command(
  index: number,
  overrides: Parameters<typeof makeAppointment>[0] = {},
  idempotency?: CreateAppointmentCommand["idempotency"],
): CreateAppointmentCommand {
  return {
    appointment: makeAppointment({
      id: `a-race-${String(index).padStart(4, "0")}`,
      doctorId: "d-race",
      patientId: `u-race-${index}`,
      ...SLOT,
      ...overrides,
    }),
    ...(idempotency ? { idempotency } : {}),
  };
}

function tally(outcomes: CreateAppointmentOutcome[]) {
  return {
    created: outcomes.filter((outcome) => outcome.type === "created"),
    replayed: outcomes.filter((outcome) => outcome.type === "replayed"),
    conflicts: outcomes.filter((outcome) => outcome.type === "conflict"),
    slotTaken: outcomes.filter(
      (outcome) =>
        outcome.type === "conflict" && outcome.code === "SLOT_TAKEN",
    ),
  };
}

beforeEach(() => {
  resetStore();
});

describe("AppointmentRepository concurrency — createIfSlotFree race", () => {
  it("lets exactly 1 of 10 simultaneous same-slot bookings win; the other 9 get SLOT_TAKEN", async () => {
    const repository = createStaticAppointmentRepository();

    // Fire all writes before awaiting any of them: every call reaches
    // `withStoreLock` while the store is still empty.
    const outcomes = await Promise.all(
      Array.from({ length: RACERS }, (_, index) =>
        repository.createIfSlotFree(command(index)),
      ),
    );

    const { created, replayed, conflicts, slotTaken } = tally(outcomes);

    // Invariant: no double-booking.
    expect(outcomes).toHaveLength(RACERS);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(RACERS - 1);
    expect(slotTaken).toHaveLength(RACERS - 1);
    // No idempotency keys were supplied, so nothing may be reported as a replay.
    expect(replayed).toHaveLength(0);

    // Store state agrees with the returned outcomes.
    const stored = await repository.listByDoctor("d-race");
    expect(stored).toHaveLength(1);
    const winner = created[0];
    if (winner?.type !== "created") throw new Error("no created outcome");
    expect(stored[0].id).toBe(winner.appointment.id);
    expect(stored[0].startAt).toBe(SLOT.startAt);
    expect(stored[0].endAt).toBe(SLOT.endAt);
  });

  it("collapses 10 simultaneous retries with the same idempotency key into 1 created + 9 replays", async () => {
    const repository = createStaticAppointmentRepository();
    const idempotency = {
      actorId: "u-race-actor",
      key: "idem-race-0001",
      fingerprint: "d-race:s1:2026-12-01T07:00:00.000Z",
    };

    const outcomes = await Promise.all(
      Array.from({ length: RACERS }, (_, index) =>
        repository.createIfSlotFree(command(index, {}, idempotency)),
      ),
    );

    const { created, replayed, conflicts } = tally(outcomes);

    expect(created).toHaveLength(1);
    expect(replayed).toHaveLength(RACERS - 1);
    expect(conflicts).toHaveLength(0);

    const winner = created[0];
    if (winner?.type !== "created") throw new Error("no created outcome");
    for (const outcome of replayed) {
      if (outcome.type !== "replayed") throw new Error("unreachable");
      expect(outcome.appointment.id).toBe(winner.appointment.id);
    }

    expect(await repository.listByDoctor("d-race")).toHaveLength(1);
    expect(
      getStore().appointments.filter((item) => item.doctorId === "d-race"),
    ).toHaveLength(1);
    const idempotencyRecord =
      getStore().idempotency["u-race-actor:idem-race-0001"];
    expect(idempotencyRecord?.appointmentId).toBe(winner.appointment.id);
  });

  it("allows 10 different doctors to book the same range (does not prove per-doctor keying)", async () => {
    const repository = createStaticAppointmentRepository();

    const outcomes = await Promise.all(
      Array.from({ length: RACERS }, (_, index) =>
        repository.createIfSlotFree(
          command(index, { doctorId: `d-race-${index}` }),
        ),
      ),
    );

    const { created, conflicts } = tally(outcomes);
    expect(created).toHaveLength(RACERS);
    expect(conflicts).toHaveLength(0);

    // Exactly one stored appointment exists per racing doctor (seed appointments
    // belong to d1/d2/d3, so the a-race prefix isolates this run).
    const stored = getStore().appointments.filter((item) =>
      item.id.startsWith("a-race-"),
    );
    expect(stored).toHaveLength(RACERS);
    expect(new Set(stored.map((item) => item.doctorId)).size).toBe(RACERS);
  });

  it("leaves no lock entries behind after racing writes settle (queue itself untested)", async () => {
    const repository = createStaticAppointmentRepository();

    await Promise.all(
      Array.from({ length: RACERS }, (_, index) =>
        repository.createIfSlotFree(command(index)),
      ),
    );

    // A leaked queue entry would block the doctor's calendar for the rest of
    // the process lifetime (lib/store.ts:119 deletes it on release). This is a
    // hygiene check only: it passes even if the lock is bypassed entirely.
    expect(getStore().locks.size).toBe(0);

    // Sanity: the repository is still usable for a non-overlapping range.
    const later = await repository.createIfSlotFree(
      command(99, {
        startAt: "2026-12-01T08:50:00.000Z",
        endAt: "2026-12-01T09:40:00.000Z",
      }),
    );
    expect(later.type).toBe("created");
  });
});
