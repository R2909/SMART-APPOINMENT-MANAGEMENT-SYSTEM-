import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAppointmentEventBus,
  getRepositories,
  resetContainer,
} from "@/lib/container";
import { AppRuntime, getAppRuntime } from "@/lib/runtime/app-runtime";

beforeEach(() => {
  getAppRuntime().reset();
});

afterEach(() => {
  getAppRuntime().reset();
});

describe("Singleton — AppRuntime", () => {
  it("returns the same process-wide runtime instance", () => {
    const first = getAppRuntime();
    const second = getAppRuntime();

    expect(first).toBeInstanceOf(AppRuntime);
    expect(first).toBe(second);
    expect(AppRuntime.getInstance()).toBe(first);
  });

  it("memoizes one repository set and event bus through the container facade", async () => {
    const runtime = getAppRuntime();
    const repositories = getRepositories();
    const eventBus = getAppointmentEventBus();

    expect(getAppRuntime()).toBe(runtime);
    expect(getRepositories()).toBe(repositories);
    expect(getAppointmentEventBus()).toBe(eventBus);
    expect(runtime.getRepositories()).toBe(repositories);
    expect(runtime.getAppointmentEventBus()).toBe(eventBus);
  });

  it("drops memoized repositories and event bus on resetContainer", () => {
    const runtime = getAppRuntime();
    const repositories = getRepositories();
    const eventBus = getAppointmentEventBus();

    resetContainer();

    expect(getAppRuntime()).toBe(runtime);
    expect(getRepositories()).not.toBe(repositories);
    expect(getAppointmentEventBus()).not.toBe(eventBus);
  });

  it("drops memoized repositories and event bus on runtime.reset", () => {
    const runtime = getAppRuntime();
    const repositories = runtime.getRepositories();
    const eventBus = runtime.getAppointmentEventBus();

    runtime.reset();

    expect(getAppRuntime()).toBe(runtime);
    expect(runtime.getRepositories()).not.toBe(repositories);
    expect(runtime.getAppointmentEventBus()).not.toBe(eventBus);
  });

  it("survives a module reload because the instance lives on globalThis", async () => {
    const runtime = getAppRuntime();
    const repositories = getRepositories();
    const eventBus = getAppointmentEventBus();

    vi.resetModules();
    const reloadedRuntime = await import("@/lib/runtime/app-runtime");
    const reloadedContainer = await import("@/lib/container");

    expect(reloadedRuntime.getAppRuntime()).toBe(runtime);
    expect(reloadedRuntime.AppRuntime.getInstance()).toBe(runtime);
    expect(reloadedContainer.getRepositories()).toBe(repositories);
    expect(reloadedContainer.getAppointmentEventBus()).toBe(eventBus);

    reloadedContainer.resetContainer();

    expect(getRepositories()).not.toBe(repositories);
    expect(getAppointmentEventBus()).not.toBe(eventBus);
  });
});
