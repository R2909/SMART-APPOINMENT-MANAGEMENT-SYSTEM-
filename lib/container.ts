import "server-only";

import type { AppointmentEventBus } from "@/lib/events";
import type { Repositories } from "@/lib/repositories/ports";
import { getAppRuntime } from "@/lib/runtime/app-runtime";

/**
 * Composition root facade.
 *
 * Delegates to the process-wide `AppRuntime` singleton (GoF Singleton), which
 * selects the repository adapter from `DATA_SOURCE` and memoizes the adapter
 * set plus the appointment event bus. The static adapters are stateless
 * facades over the process-wide demo store, so a process-level singleton is
 * safe. Never import this from a Client Component.
 */
export function getRepositories(): Repositories {
  return getAppRuntime().getRepositories();
}

/**
 * Composition root for appointment side effects.
 *
 * Supabase RPCs already append to `appointment_events` inside their
 * transaction, so only the notification observer is registered there. Static
 * mode registers both the audit and notification observers.
 */
export function getAppointmentEventBus(): AppointmentEventBus {
  return getAppRuntime().getAppointmentEventBus();
}

/** Test/demo helper: drop the memoized adapter set. */
export function resetContainer(): void {
  getAppRuntime().reset();
}
