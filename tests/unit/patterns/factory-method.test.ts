import { describe, expect, it } from "vitest";

import { getNotificationFactory } from "@/lib/notifications/registry";
import { makeEvent } from "../../helpers/fixtures";

describe("Factory Method — notification factories", () => {
  it("creates the expected drafts for a new appointment", () => {
    const factory = getNotificationFactory("appointment.created");
    expect(factory).toBeDefined();

    const drafts = factory!.create(makeEvent("appointment.created"));
    expect(drafts.map((draft) => draft.channel)).toEqual(["in_app", "email"]);
    expect(drafts.every((draft) => draft.template === "appointment.pending")).toBe(
      true,
    );
  });

  it("creates in-app, email, and SMS drafts when an appointment is approved", () => {
    const factory = getNotificationFactory("appointment.approved");
    const drafts = factory!.create(makeEvent("appointment.approved"));
    expect(drafts.map((draft) => draft.channel)).toEqual([
      "in_app",
      "email",
      "sms",
    ]);
    expect(drafts.find((draft) => draft.channel === "sms")?.recipient).toBe(
      "0551111111",
    );
  });

  it("creates a single in-app draft for completion and no-show", () => {
    for (const type of ["appointment.completed", "appointment.no_show"] as const) {
      const drafts = getNotificationFactory(type)!.create(makeEvent(type));
      expect(drafts).toHaveLength(1);
      expect(drafts[0].channel).toBe("in_app");
    }
  });

  it("returns undefined for an unregistered event type", () => {
    expect(
      getNotificationFactory("appointment.unknown" as never),
    ).toBeUndefined();
  });
});
