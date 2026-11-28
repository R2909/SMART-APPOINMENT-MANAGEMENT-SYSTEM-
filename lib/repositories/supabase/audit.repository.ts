import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { AuditEvent } from "@/lib/domain/types";
import {
  toAuditEvent,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type { AuditRepository } from "@/lib/repositories/ports";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export function createSupabaseAuditRepository(): AuditRepository {
  return {
    async append(event): Promise<void> {
      const supabase = createAdminClient();
      const { error } = await supabase.from("appointment_events").insert({
        appointment_id: event.appointmentId,
        event_type: event.type,
        actor_id: event.actorId || null,
        actor_name: event.actorName,
        summary: event.summary,
        payload: {},
      });
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر تسجيل حدث الموعد في سجل التدقيق.",
        );
      }
    },

    async list(appointmentId?: string): Promise<AuditEvent[]> {
      const supabase = await createClient();
      let query = supabase
        .from("appointment_events")
        .select("*")
        .order("created_at", { ascending: false });
      if (appointmentId) {
        query = query.eq("appointment_id", appointmentId);
      }
      const { data, error } = await query;
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر تحميل سجل تدقيق المواعيد.",
        );
      }
      return ((data ?? []) as Row[]).map(toAuditEvent);
    },
  };
}
