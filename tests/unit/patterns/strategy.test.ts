import { describe, expect, it } from "vitest";

import type { NotificationRecord } from "@/lib/domain/types";
import type { NotificationChannel } from "@/lib/notifications/channel";
import { NotificationDispatcher } from "@/lib/notifications/dispatcher";
import type { NotificationRepository } from "@/lib/repositories/ports";
import { makeEvent } from "../../helpers/fixtures";

function memoryRepository(): NotificationRepository {
  const records: NotificationRecord[] = [];
  return {
    append: async (record) => {
      records.push(record);
    },
    list: async () => [...records],
    listByPatient: async () => [],
    claimBatch: async () => [],
    update: async () => {},
    findByDedupeKey: async () => undefined,
  };
}

describe("Strategy — notification channels", () => {
  it("sends through every draft channel and records the delivery", async () => {
    const repository = memoryRepository();
    const inApp: NotificationChannel = {
      id: "in_app",
      send: async () => ({ status: "sent" }),
    };
    const email: NotificationChannel = {
      id: "email",
      send: async () => ({ status: "sent" }),
    };
    const dispatcher = new NotificationDispatcher(repository, [inApp, email]);

    const records = await dispatcher.dispatch(makeEvent("appointment.created"));

    expect(records).toHaveLength(2);
    expect(records.map((record) => record.channel)).toEqual(["in_app", "email"]);
    expect(records.every((record) => record.status === "sent")).toBe(true);
    expect(await repository.list()).toHaveLength(2);
  });

  it("isolates a failing channel and keeps the other deliveries", async () => {
    const repository = memoryRepository();
    const inApp: NotificationChannel = {
      id: "in_app",
      send: async () => ({ status: "sent" }),
    };
    const email: NotificationChannel = {
      id: "email",
      send: async () => {
        throw new Error("provider down");
      },
    };
    const dispatcher = new NotificationDispatcher(repository, [inApp, email]);

    const records = await dispatcher.dispatch(makeEvent("appointment.created"));

    expect(records.find((record) => record.channel === "in_app")?.status).toBe(
      "sent",
    );
    const failed = records.find((record) => record.channel === "email");
    expect(failed?.status).toBe("failed");
    expect(failed?.error).toBe("provider down");
  });

  it("records a failure for a channel that is not registered", async () => {
    const repository = memoryRepository();
    const dispatcher = new NotificationDispatcher(repository, []);
    const records = await dispatcher.dispatch(makeEvent("appointment.created"));

    expect(records).toHaveLength(2);
    expect(records.every((record) => record.status === "failed")).toBe(true);
  });
});
