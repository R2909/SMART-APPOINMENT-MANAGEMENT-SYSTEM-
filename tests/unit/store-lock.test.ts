import { beforeEach, describe, expect, it } from "vitest";

import { getStore, resetStore, withStoreLock } from "@/lib/store";

/**
 * The booking repository relies on `withStoreLock` to serialize per-doctor
 * writes. The contract suite proves the synchronous check-and-insert; this test
 * proves the queue itself, which a bypass would otherwise hide.
 */
describe("withStoreLock", () => {
  beforeEach(() => {
    resetStore();
  });

  it("serializes async work for the same key", async () => {
    let active = 0;
    let maxActive = 0;
    let release!: () => void;
    let enteredFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const firstEntered = new Promise<void>((resolve) => {
      enteredFirst = resolve;
    });

    const first = withStoreLock("booking:d1", async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      enteredFirst();
      await gate;
      active -= 1;
    });
    await firstEntered;
    expect(active).toBe(1);

    let secondRan = false;
    const second = withStoreLock("booking:d1", async () => {
      secondRan = true;
      active += 1;
      maxActive = Math.max(maxActive, active);
      active -= 1;
    });

    await Promise.resolve();
    expect(secondRan).toBe(false); // still queued behind the gate
    expect(active).toBe(1);

    release();
    await Promise.all([first, second]);

    expect(secondRan).toBe(true);
    expect(maxActive).toBe(1);
    expect(getStore().locks.size).toBe(0);
  });

  it("does not block a different key", async () => {
    let release!: () => void;
    let enteredFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const firstEntered = new Promise<void>((resolve) => {
      enteredFirst = resolve;
    });

    const first = withStoreLock("booking:d1", async () => {
      enteredFirst();
      await gate;
    });
    await firstEntered;

    let ran = false;
    await withStoreLock("booking:d2", async () => {
      ran = true;
    });
    expect(ran).toBe(true);
    expect(getStore().locks.size).toBe(1);

    release();
    await first;
    expect(getStore().locks.size).toBe(0);
  });

  it("releases the lock when the callback throws", async () => {
    await expect(
      withStoreLock("booking:d1", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    expect(getStore().locks.size).toBe(0);
  });
});
