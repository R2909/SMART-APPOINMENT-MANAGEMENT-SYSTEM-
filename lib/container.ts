import "server-only";

import { env } from "@/lib/config/env";
import {
  createAppointmentEventBus,
  type AppointmentEventBus,
} from "@/lib/events";
import type { Repositories } from "@/lib/repositories/ports";
import { createStaticRepositories } from "@/lib/repositories/static";
import { createSupabaseRepositories } from "@/lib/repositories/supabase";

/**
 * Composition root.
 *
 * Selects the repository adapter from `DATA_SOURCE` and memoizes the result.
 * The static adapters are stateless facades over the process-wide demo store,
 * so a module-level singleton is safe. Never import this from a Client
 * Component.
 */
let repositories: Repositories | undefined;

export function getRepositories(): Repositories {
  if (!repositories) {
    repositories =
      env.DATA_SOURCE === "supabase"
        ? createSupabaseRepositories()
        : createStaticRepositories();
  }
  return repositories;
}

let eventBus: AppointmentEventBus | undefined;

/**
 * Composition root for appointment side effects.
 *
 * Supabase RPCs already append to `appointment_events` inside their
 * transaction, so only the notification observer is registered there. Static
 * mode registers both the audit and notification observers.
 */
export function getAppointmentEventBus(): AppointmentEventBus {
  if (!eventBus) {
    const repos = getRepositories();
    eventBus = createAppointmentEventBus({
      audit: repos.audit,
      notifications: repos.notifications,
      includeAudit: env.DATA_SOURCE !== "supabase",
    });
  }
  return eventBus;
}

/** Test/demo helper: drop the memoized adapter set. */
export function resetContainer(): void {
  repositories = undefined;
  eventBus = undefined;
}
