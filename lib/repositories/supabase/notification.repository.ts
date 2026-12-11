import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { NotificationRecord } from "@/lib/domain/types";
import {
  toNotificationRecord,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type { NotificationRepository } from "@/lib/repositories/ports";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export function createSupabaseNotificationRepository(): NotificationRepository {
  return {
    async append(record): Promise<void> {
      const supabase = createAdminClient();
      const { error } = await supabase.from("notifications").insert({
        appointment_id: record.appointmentId || null,
        patient_id: record.patientId || null,
        channel: record.channel,
        recipient: record.recipient,
        template: record.template,
        status: record.status,
        error: record.error ?? null,
      });
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر تسجيل الإشعار في قاعدة البيانات.",
        );
      }
    },

    async list(): Promise<NotificationRecord[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر تحميل صندوق الإشعارات.",
        );
      }
      return ((data ?? []) as Row[]).map(toNotificationRecord);
    },
  };
}
