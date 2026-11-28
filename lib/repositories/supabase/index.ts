import "server-only";

import type { Repositories } from "@/lib/repositories/ports";
import { createSupabaseAppointmentRepository } from "@/lib/repositories/supabase/appointment.repository";
import { createSupabaseAuditRepository } from "@/lib/repositories/supabase/audit.repository";
import { createSupabaseAvailabilityRepository } from "@/lib/repositories/supabase/availability.repository";
import { createSupabaseCatalogRepository } from "@/lib/repositories/supabase/catalog.repository";
import { createSupabaseIdempotencyRepository } from "@/lib/repositories/supabase/idempotency.repository";
import { createSupabaseNotificationRepository } from "@/lib/repositories/supabase/notification.repository";
import { createSupabaseUserRepository } from "@/lib/repositories/supabase/user.repository";

/**
 * Supabase adapter set.
 *
 * Reads use the request-scoped server client so RLS applies. The two privileged
 * writes (notification outbox and the append-only audit fallback) use the
 * server-only service-role client; the normal appointment path never does.
 */
export function createSupabaseRepositories(): Repositories {
  const idempotency = createSupabaseIdempotencyRepository();
  return {
    catalog: createSupabaseCatalogRepository(),
    availability: createSupabaseAvailabilityRepository(),
    appointments: createSupabaseAppointmentRepository(idempotency),
    users: createSupabaseUserRepository(),
    notifications: createSupabaseNotificationRepository(),
    audit: createSupabaseAuditRepository(),
    idempotency,
  };
}
