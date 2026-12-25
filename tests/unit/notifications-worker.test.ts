import { beforeEach, describe, expect, it } from "vitest";

import { getRepositories, resetContainer } from "@/lib/container";
import type { NotificationChannel } from "@/lib/notifications/channel";
import {
  NOTIFICATION_MAX_ATTEMPTS,
  NotificationOutbox,
} from "@/lib/notifications/outbox";
import {
  backoffDelayMs,
  enqueueDueReminders,
  processNotificationQueue,
} from "@/lib/notifications/worker";
import { makeAppointment, makeEvent } from "../helpers/fixtures";
import { getStore, resetStore } from "@/lib/store";

beforeEach(() => {
  resetStore();
  resetContainer();
});

const failingChannel = (error = "provider down"): NotificationChannel => ({
  id: "in_app",
  send: async () => {
    throw new Error(error);
  },
});

describe("durable outbox enqueue (#16)", () => {
  it("persists pending records instead of delivering inline", async () => {
    const outbox = new NotificationOutbox(getRepositories().notifications);
    const records = await outbox.dispatch(makeEvent("appointment.created"));

    expect(records).toHaveLength(2);
    expect(records.map((record) => record.channel)).toEqual(["in_app", "email"]);
    for (const record of records) {
      expect(record.status).toBe("pending");
      expect(record.attempts).toBe(0);
      expect(record.attemptsRemaining).toBe(NOTIFICATION_MAX_ATTEMPTS);
      expect(record.nextAttemptAt).toBeTruthy();
    }
    expect(getStore().notifications).toHaveLength(2);
  });
});

describe("notification worker (#16)", () => {
  it("delivers pending rows and marks them sent with an attempt count", async () => {
    const outbox = new NotificationOutbox(getRepositories().notifications);
    await outbox.dispatch(makeEvent("appointment.approved"));

    const result = await processNotificationQueue({ limit: 25 });
    expect(result).toEqual({ processed: 3, sent: 3, retried: 0, failed: 0 });
    for (const record of getStore().notifications) {
      expect(record.status).toBe("sent");
      expect(record.attempts).toBe(1);
      expect(record.lockedAt).toBeUndefined();
      expect(record.nextAttemptAt).toBeUndefined();
    }
  });

  it("retries failures with increasing backoff and fails terminally after 5 attempts", async () => {
    expect(backoffDelayMs(1)).toBe(60_000);
    expect(backoffDelayMs(2)).toBe(120_000);
    expect(backoffDelayMs(3)).toBe(240_000);
    expect(backoffDelayMs(25)).toBe(60 * 60 * 1000);

    const repository = getRepositories().notifications;
    const t0 = new Date("2026-12-25T10:00:00.000Z");
    await repository.append({
      id: "n-retry",
      appointmentId: "a-retry",
      channel: "in_app",
      recipient: "u-patient",
      template: "appointment.confirmed",
      status: "pending",
      attempts: 0,
      attemptsRemaining: NOTIFICATION_MAX_ATTEMPTS,
      nextAttemptAt: t0.toISOString(),
      createdAt: t0.toISOString(),
      updatedAt: t0.toISOString(),
    });

    let now = t0;
    const firstRun = await processNotificationQueue({
      now,
      channels: [failingChannel()],
    });
    expect(firstRun).toEqual({ processed: 1, sent: 0, retried: 1, failed: 0 });
    let record = (await repository.list())[0]!;
    expect(record.status).toBe("pending");
    expect(record.attempts).toBe(1);
    expect(record.attemptsRemaining).toBe(4);
    expect(record.error).toBe("provider down");
    expect(record.nextAttemptAt).toBe(
      new Date(t0.getTime() + backoffDelayMs(1)).toISOString(),
    );

    // Not due yet: a second run before nextAttemptAt does nothing.
    const early = await processNotificationQueue({
      now: new Date(t0.getTime() + 30_000),
      channels: [failingChannel()],
    });
    expect(early.processed).toBe(0);

    let lastResult = firstRun;
    for (let attempt = 2; attempt <= NOTIFICATION_MAX_ATTEMPTS; attempt += 1) {
      now = new Date(now.getTime() + 2 * 60 * 60 * 1000);
      lastResult = await processNotificationQueue({
        now,
        channels: [failingChannel()],
      });
      record = (await repository.list())[0]!;
    }
    expect(lastResult.failed).toBe(1);
    expect(record.status).toBe("failed");
    expect(record.attempts).toBe(NOTIFICATION_MAX_ATTEMPTS);
    expect(record.attemptsRemaining).toBe(0);
    expect(record.lockedAt).toBeUndefined();
    expect(record.nextAttemptAt).toBeUndefined();
  });

  it("reclaims rows stuck in sending after the lock TTL", async () => {
    const repository = getRepositories().notifications;
    const t0 = new Date("2026-12-25T10:00:00.000Z");
    await repository.append({
      id: "n-stuck",
      appointmentId: "a-stuck",
      channel: "in_app",
      recipient: "u-patient",
      template: "appointment.confirmed",
      status: "sending",
      attempts: 1,
      attemptsRemaining: NOTIFICATION_MAX_ATTEMPTS,
      lockedAt: new Date(t0.getTime() - 11 * 60 * 1000).toISOString(),
      createdAt: new Date(t0.getTime() - 15 * 60 * 1000).toISOString(),
    });

    const claimed = await repository.claimBatch(
      5,
      t0.toISOString(),
      new Date(t0.getTime() - 10 * 60 * 1000).toISOString(),
    );
    expect(claimed.map((row) => row.id)).toEqual(["n-stuck"]);
    const stored = (await repository.list())[0]!;
    expect(stored.status).toBe("sending");
    expect(stored.attempts).toBe(2);
    expect(stored.lockedAt).toBe(t0.toISOString());
  });
});

describe("reminders and opt-out (#16)", () => {
  const now = new Date("2026-12-25T10:00:00.000Z");
  const at = (hours: number) =>
    new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();

  function seedAppointment(
    id: string,
    startAt: string,
    overrides: Parameters<typeof makeAppointment>[0] = {},
  ) {
    getStore().appointments.push(
      makeAppointment({
        id,
        doctorId: "d1",
        patientId: "u-patient",
        status: "confirmed",
        startAt,
        endAt: new Date(Date.parse(startAt) + 50 * 60 * 1000).toISOString(),
        ...overrides,
      }),
    );
  }

  it("enqueues one 24h and one 1h reminder and is idempotent", async () => {
    seedAppointment("a-24h", at(23));
    seedAppointment("a-1h", at(0.75));
    seedAppointment("a-cancelled", at(23), { status: "cancelled" });
    seedAppointment("a-far", at(48));

    const first = await enqueueDueReminders({ now });
    expect(first).toEqual({ enqueued: 2, skippedOptOut: 0 });
    const reminders = getStore().notifications.filter((n) =>
      n.dedupeKey?.startsWith("reminder"),
    );
    expect(reminders.map((n) => n.dedupeKey).sort()).toEqual([
      "reminder1:a-1h",
      "reminder24:a-24h",
    ]);
    expect(reminders.every((n) => n.status === "pending")).toBe(true);
    expect(reminders.find((n) => n.dedupeKey?.startsWith("reminder1:"))?.template)
      .toBe("appointment.reminder.1h");
    expect(reminders.find((n) => n.dedupeKey?.startsWith("reminder24:"))?.template)
      .toBe("appointment.reminder.24h");

    const second = await enqueueDueReminders({ now });
    expect(second.enqueued).toBe(0);
    expect(
      getStore().notifications.filter((n) => n.dedupeKey?.startsWith("reminder")),
    ).toHaveLength(2);
  });

  it("skips reminders for opted-out patients", async () => {
    const patient = getStore().users.find((user) => user.id === "u-patient");
    expect(patient).toBeDefined();
    patient!.reminderOptOut = true;
    seedAppointment("a-optout", at(23));

    const result = await enqueueDueReminders({ now });
    expect(result).toEqual({ enqueued: 0, skippedOptOut: 1 });
    expect(getStore().notifications).toHaveLength(0);
  });
});
