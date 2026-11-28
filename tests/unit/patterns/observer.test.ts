import { describe, expect, it } from "vitest";

import { AppointmentEventBus } from "@/lib/events/bus";
import type { AppointmentObserver } from "@/lib/events/observer";
import { makeEvent } from "../../helpers/fixtures";

describe("Observer — appointment event bus", () => {
  it("notifies every subscriber exactly once", async () => {
    const calls: string[] = [];
    const first: AppointmentObserver = {
      id: "first",
      handle: async () => {
        calls.push("first");
      },
    };
    const second: AppointmentObserver = {
      id: "second",
      handle: async () => {
        calls.push("second");
      },
    };
    const bus = new AppointmentEventBus().subscribe(first).subscribe(second);

    await bus.publish(makeEvent("appointment.created"));

    expect(calls).toEqual(["first", "second"]);
  });

  it("does not reject or roll back when one observer throws", async () => {
    const calls: string[] = [];
    const healthy: AppointmentObserver = {
      id: "healthy",
      handle: async () => {
        calls.push("healthy");
      },
    };
    const failing: AppointmentObserver = {
      id: "failing",
      handle: async () => {
        calls.push("failing");
        throw new Error("notification provider down");
      },
    };
    const bus = new AppointmentEventBus().subscribe(failing).subscribe(healthy);

    await expect(
      bus.publish(makeEvent("appointment.cancelled")),
    ).resolves.toBeUndefined();
    expect(calls).toEqual(["failing", "healthy"]);
  });

  it("supports unsubscribing an observer", async () => {
    const calls: string[] = [];
    const observer: AppointmentObserver = {
      id: "temporary",
      handle: async () => {
        calls.push("temporary");
      },
    };
    const bus = new AppointmentEventBus().subscribe(observer);
    bus.unsubscribe("temporary");

    await bus.publish(makeEvent("appointment.approved"));

    expect(calls).toEqual([]);
  });
});
