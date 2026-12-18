import "server-only";

import { env } from "@/lib/config/env";
import {
  createAppointmentEventBus,
  type AppointmentEventBus,
} from "@/lib/events";
import type { Repositories } from "@/lib/repositories/ports";
import { createStaticRepositories } from "@/lib/repositories/static";
import { createSupabaseRepositories } from "@/lib/repositories/supabase";

const RUNTIME_KEY = Symbol.for("sakina.app.runtime.v1");

type GlobalWithRuntime = typeof globalThis & {
  [key: symbol]: AppRuntime | undefined;
};

/**
 * Process-wide composition root (GoF Singleton).
 *
 * Next.js can evaluate server modules more than once (HMR, route bundles), so
 * the single instance is anchored on `globalThis` under a `Symbol.for` key
 * instead of a module-local variable. That keeps one repository adapter set
 * and one event bus for the lifetime of the process until `reset()`.
 */
export class AppRuntime {
  private repositories: Repositories | undefined;
  private eventBus: AppointmentEventBus | undefined;

  private constructor() {}

  static getInstance(): AppRuntime {
    const globalRuntime = globalThis as GlobalWithRuntime;
    let instance = globalRuntime[RUNTIME_KEY];
    if (!instance) {
      instance = new AppRuntime();
      globalRuntime[RUNTIME_KEY] = instance;
    }
    return instance;
  }

  /**
   * Selects the repository adapter from `DATA_SOURCE` and memoizes the result.
   * The static adapters are stateless facades over the process-wide demo store,
   * so a process-level singleton is safe. Never import this from a Client
   * Component.
   */
  getRepositories(): Repositories {
    if (!this.repositories) {
      this.repositories =
        env.DATA_SOURCE === "supabase"
          ? createSupabaseRepositories()
          : createStaticRepositories();
    }
    return this.repositories;
  }

  /**
   * Composition root for appointment side effects.
   *
   * Supabase RPCs already append to `appointment_events` inside their
   * transaction, so only the notification observer is registered there. Static
   * mode registers both the audit and notification observers.
   */
  getAppointmentEventBus(): AppointmentEventBus {
    if (!this.eventBus) {
      const repos = this.getRepositories();
      this.eventBus = createAppointmentEventBus({
        audit: repos.audit,
        notifications: repos.notifications,
        includeAudit: env.DATA_SOURCE !== "supabase",
      });
    }
    return this.eventBus;
  }

  /** Test/demo helper: drop the memoized adapter set and event bus. */
  reset(): void {
    this.repositories = undefined;
    this.eventBus = undefined;
  }
}

/** Accessor for the process-wide runtime singleton. */
export function getAppRuntime(): AppRuntime {
  return AppRuntime.getInstance();
}
