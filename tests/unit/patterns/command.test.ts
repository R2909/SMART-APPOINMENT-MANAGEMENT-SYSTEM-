import { describe, expect, it, vi } from "vitest";

import {
  ApproveAppointmentCommand,
  CancelAppointmentCommand,
  RejectAppointmentCommand,
} from "@/lib/commands/appointment-commands";
import { CommandInvoker, type Command } from "@/lib/commands/command";
import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import type { Appointment, SessionUser } from "@/lib/domain/types";
import { makeAppointment } from "../../helpers/fixtures";

const admin: SessionUser = {
  id: "u-admin-command",
  name: "إدارة الاختبار",
  email: "admin@example.com",
  role: "admin",
  isGuest: false,
};

describe("Command — appointment commands", () => {
  it("approve command delegates with appointment id and actor", async () => {
    const result = ok<Appointment>(makeAppointment({ status: "confirmed" }));
    const handler = vi.fn(
      async (_appointmentId: string, _actor: SessionUser) => result,
    );

    const command = new ApproveAppointmentCommand(
      { appointmentId: "a-1", actor: admin },
      handler,
    );

    expect(command.id).toBe("approve:a-1");
    await expect(command.execute()).resolves.toBe(result);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith("a-1", admin);
  });

  it("reject command delegates with appointment id, actor, and reason", async () => {
    const result = ok<Appointment>(makeAppointment({ status: "cancelled" }));
    const handler = vi.fn(
      async (
        _appointmentId: string,
        _actor: SessionUser,
        _reason?: string,
      ) => result,
    );

    const command = new RejectAppointmentCommand(
      { appointmentId: "a-2", actor: admin, reason: "سبب الرفض" },
      handler,
    );

    expect(command.id).toBe("reject:a-2");
    await expect(command.execute()).resolves.toBe(result);
    expect(handler).toHaveBeenCalledWith("a-2", admin, "سبب الرفض");
  });

  it("cancel command delegates with appointment id, actor, and reason", async () => {
    const result = fail<Appointment>(
      "INVALID_TRANSITION",
      "لا يمكن إلغاء هذا الموعد في حالته الحالية.",
    );
    const handler = vi.fn(
      async (
        _appointmentId: string,
        _actor: SessionUser,
        _reason?: string,
      ): Promise<ActionResult<Appointment>> => result,
    );

    const command = new CancelAppointmentCommand(
      { appointmentId: "a-3", actor: admin, reason: "طلب المريض" },
      handler,
    );

    expect(command.id).toBe("cancel:a-3");
    await expect(command.execute()).resolves.toBe(result);
    expect(handler).toHaveBeenCalledWith("a-3", admin, "طلب المريض");
  });
});

describe("Command — CommandInvoker", () => {
  it("maps successful and failed command values", async () => {
    const invoker = new CommandInvoker();

    const success = await invoker.execute({
      id: "success",
      execute: async () => 42,
    });
    expect(success).toEqual({ id: "success", ok: true, value: 42 });

    const failure = fail<number>("NOT_FOUND", "missing");
    const mapped = await invoker.execute({
      id: "mapped",
      execute: async () => failure,
    });
    expect(mapped).toEqual({ id: "mapped", ok: true, value: failure });
  });

  it("never throws when a command rejects", async () => {
    const invoker = new CommandInvoker();
    const error = new Error("boom");

    const outcome = await invoker.execute({
      id: "explode",
      execute: async () => {
        throw error;
      },
    });

    expect(outcome).toEqual({ id: "explode", ok: false, error });
  });

  it("runs commands sequentially and continues after failures", async () => {
    const calls: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let secondStarted = false;
    const thrown = new Error("second failed");

    const commands: Command<number>[] = [
      {
        id: "first",
        execute: async () => {
          calls.push("first:start");
          await firstGate;
          calls.push("first:end");
          return 1;
        },
      },
      {
        id: "second",
        execute: async () => {
          secondStarted = true;
          calls.push("second");
          throw thrown;
        },
      },
      {
        id: "third",
        execute: async () => {
          calls.push("third");
          return 3;
        },
      },
    ];

    const pending = new CommandInvoker().executeAll(commands);
    await Promise.resolve();

    expect(calls).toEqual(["first:start"]);
    expect(secondStarted).toBe(false);

    releaseFirst();
    const outcomes = await pending;

    expect(secondStarted).toBe(true);
    expect(calls).toEqual(["first:start", "first:end", "second", "third"]);
    expect(outcomes).toEqual([
      { id: "first", ok: true, value: 1 },
      { id: "second", ok: false, error: thrown },
      { id: "third", ok: true, value: 3 },
    ]);
  });

  it("returns an empty list when there are no commands", async () => {
    await expect(new CommandInvoker().executeAll([])).resolves.toEqual([]);
  });
});
