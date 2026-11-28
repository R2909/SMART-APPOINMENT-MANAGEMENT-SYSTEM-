import { beforeEach, describe, expect, it } from "vitest";

import { createStaticAppointmentRepository } from "@/lib/repositories/static/appointment.repository";
import type { CreateAppointmentCommand } from "@/lib/repositories/ports";
import { resetStore } from "@/lib/store";
import { makeAppointment } from "../helpers/fixtures";

function command(
  overrides: Parameters<typeof makeAppointment>[0] = {},
  idempotency?: CreateAppointmentCommand["idempotency"],
): CreateAppointmentCommand {
  return {
    appointment: makeAppointment({ doctorId: "d-test", ...overrides }),
    ...(idempotency ? { idempotency } : {}),
  };
}

beforeEach(() => {
  resetStore();
});

describe("AppointmentRepository contract — static adapter", () => {
  it("creates one appointment per free range", async () => {
    const repository = createStaticAppointmentRepository();
    const result = await repository.createIfSlotFree(command());

    expect(result.type).toBe("created");
    expect(await repository.listByDoctor("d-test")).toHaveLength(1);
  });

  it("rejects an overlapping range for the same doctor", async () => {
    const repository = createStaticAppointmentRepository();
    await repository.createIfSlotFree(command());

    const second = await repository.createIfSlotFree(
      command({ id: "a-test-0002", patientId: "u-patient-2" }),
    );

    expect(second).toEqual({ type: "conflict", code: "SLOT_TAKEN" });
    expect(await repository.listByDoctor("d-test")).toHaveLength(1);
  });

  it("allows an adjacent half-open range", async () => {
    const repository = createStaticAppointmentRepository();
    await repository.createIfSlotFree(command());

    const adjacent = await repository.createIfSlotFree(
      command({
        id: "a-test-0002",
        startAt: "2026-12-01T07:50:00.000Z",
        endAt: "2026-12-01T08:40:00.000Z",
      }),
    );

    expect(adjacent.type).toBe("created");
    expect(await repository.listByDoctor("d-test")).toHaveLength(2);
  });

  it("replays the same idempotency key and rejects a different fingerprint", async () => {
    const repository = createStaticAppointmentRepository();
    const idempotency = {
      actorId: "u-patient-1",
      key: "idem-contract-0001",
      fingerprint: "d-test:s1:2026-12-01T07:00:00.000Z",
    };

    const first = await repository.createIfSlotFree(command({}, idempotency));
    const replay = await repository.createIfSlotFree(command({}, idempotency));

    expect(first.type).toBe("created");
    expect(replay.type).toBe("replayed");
    if (first.type === "created" && replay.type === "replayed") {
      expect(replay.appointment.id).toBe(first.appointment.id);
    }
    expect(await repository.listByDoctor("d-test")).toHaveLength(1);

    const reused = await repository.createIfSlotFree(
      command(
        {
          id: "a-test-0002",
          startAt: "2026-12-01T08:00:00.000Z",
          endAt: "2026-12-01T08:50:00.000Z",
        },
        { ...idempotency, fingerprint: "different" },
      ),
    );
    expect(reused).toEqual({
      type: "conflict",
      code: "IDEMPOTENCY_KEY_REUSED",
    });
  });

  it("rejects a reschedule into a taken range", async () => {
    const repository = createStaticAppointmentRepository();
    const first = await repository.createIfSlotFree(command());
    const second = await repository.createIfSlotFree(
      command({
        id: "a-test-0002",
        startAt: "2026-12-01T10:00:00.000Z",
        endAt: "2026-12-01T10:50:00.000Z",
      }),
    );
    expect(first.type).toBe("created");
    expect(second.type).toBe("created");
    if (second.type !== "created") throw new Error("fixture failed");

    const moved = {
      ...second.appointment,
      startAt: "2026-12-01T07:30:00.000Z",
      endAt: "2026-12-01T08:20:00.000Z",
      version: second.appointment.version + 1,
    };

    await expect(repository.save(moved)).rejects.toMatchObject({
      code: "SLOT_TAKEN",
    });
  });

  it("frees the range when an appointment is cancelled", async () => {
    const repository = createStaticAppointmentRepository();
    const first = await repository.createIfSlotFree(command());
    if (first.type !== "created") throw new Error("fixture failed");

    await repository.save({ ...first.appointment, status: "cancelled" });

    const replacement = await repository.createIfSlotFree(
      command({ id: "a-test-0002", patientId: "u-patient-2" }),
    );
    expect(replacement.type).toBe("created");
  });
});
