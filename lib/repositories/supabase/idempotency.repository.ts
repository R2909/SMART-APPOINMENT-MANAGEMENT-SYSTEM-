import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { Row } from "@/lib/repositories/supabase/mappers";
import type {
  IdempotencyRecord,
  IdempotencyRepository,
} from "@/lib/repositories/ports";
import { createClient } from "@/lib/supabase/server";

/**
 * Idempotency lives on the appointment row in Supabase; the booking RPC owns
 * the write. This adapter only reads the replay record and treats `save` as a
 * no-op so the service contract stays identical to the static adapter.
 */
export function createSupabaseIdempotencyRepository(): IdempotencyRepository {
  return {
    async get(actorId, key): Promise<IdempotencyRecord | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("id, request_fingerprint, created_at")
        .eq("patient_id", actorId)
        .eq("idempotency_key", key)
        .maybeSingle();
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر التحقق من مفتاح الطلب.",
        );
      }
      if (!data) return undefined;
      const row = data as Row;
      return {
        fingerprint: String(row.request_fingerprint ?? ""),
        appointmentId: String(row.id),
        createdAt: String(row.created_at ?? ""),
      };
    },

    async save(): Promise<void> {
      // Intentionally empty: `book_appointment` writes the idempotency fields
      // inside the same transaction as the appointment.
    },
  };
}
