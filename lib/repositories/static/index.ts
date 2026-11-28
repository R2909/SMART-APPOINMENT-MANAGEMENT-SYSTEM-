import "server-only";

import type { Repositories } from "@/lib/repositories/ports";
import { createStaticCatalogRepository } from "@/lib/repositories/static/catalog.repository";
import { createStaticAvailabilityRepository } from "@/lib/repositories/static/availability.repository";
import { createStaticAppointmentRepository } from "@/lib/repositories/static/appointment.repository";
import { createStaticUserRepository } from "@/lib/repositories/static/user.repository";
import { createStaticNotificationRepository } from "@/lib/repositories/static/notification.repository";
import { createStaticAuditRepository } from "@/lib/repositories/static/audit.repository";
import { createStaticIdempotencyRepository } from "@/lib/repositories/static/idempotency.repository";

/**
 * Builds the static repository set. Adapters are stateless facades over the
 * process-wide demo store, so a single instance can be memoized safely.
 */
export function createStaticRepositories(): Repositories {
  return {
    catalog: createStaticCatalogRepository(),
    availability: createStaticAvailabilityRepository(),
    appointments: createStaticAppointmentRepository(),
    users: createStaticUserRepository(),
    notifications: createStaticNotificationRepository(),
    audit: createStaticAuditRepository(),
    idempotency: createStaticIdempotencyRepository(),
  };
}
