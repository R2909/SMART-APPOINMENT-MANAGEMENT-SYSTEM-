import { afterEach, describe, expect, it, vi } from "vitest";

import { EmailChannel } from "@/lib/notifications/channels/email.channel";
import { SmsChannel } from "@/lib/notifications/channels/sms.channel";

const MESSAGE = {
  appointmentId: "apt-1234",
  channel: "email" as const,
  recipient: "secret.patient@example.com",
  template: "appointment.confirmed",
  subject: "s",
  body: "b",
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("notification channel logs (#53)", () => {
  it("email console adapter never logs the recipient address", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await new EmailChannel().send(MESSAGE);
    const output = info.mock.calls.flat().join(" ");
    expect(output).toContain("appointment.confirmed");
    expect(output).not.toContain("secret.patient@example.com");
  });

  it("sms console adapter never logs the phone number", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await new SmsChannel().send({
      ...MESSAGE,
      channel: "sms",
      recipient: "0551234567",
    });
    const output = info.mock.calls.flat().join(" ");
    expect(output).toContain("appointment.confirmed");
    expect(output).not.toContain("0551234567");
  });
});
