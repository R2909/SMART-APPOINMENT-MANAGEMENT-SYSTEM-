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

function rowFromRecord(record: NotificationRecord) {
  return {
    appointment_id: record.appointmentId || null,
    patient_id: record.patientId || null,
    channel: record.channel,
    recipient: record.recipient,
    template: record.template,
    status: record.status,
    error: record.error ?? null,
    attempts: record.attempts ?? 0,
    attempts_remaining: record.attemptsRemaining ?? 5,
    next_attempt_at: record.nextAttemptAt ?? null,
    locked_at: record.lockedAt ?? null,
    dedupe_key: record.dedupeKey ?? null,
  };
}

function patchToRow(
  patch: Partial<Omit<NotificationRecord, "id" | "createdAt">>,
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if ("status" in patch) row.status = patch.status;
  if ("error" in patch) row.error = patch.error ?? null;
  if ("attempts" in patch) row.attempts = patch.attempts;
  if ("attemptsRemaining" in patch) {
    row.attempts_remaining = patch.attemptsRemaining;
  }
  if ("nextAttemptAt" in patch) {
    row.next_attempt_at = patch.nextAttemptAt ?? null;
  }
  if ("lockedAt" in patch) row.locked_at = patch.lockedAt ?? null;
  if ("updatedAt" in patch) row.updated_at = patch.updatedAt;
  return row;
}

/**
 * Supabase outbox adapter.
 *
 * Requires migration `0014_outbox_worker.sql` for the new enum values and
 * columns (`next_attempt_at`, `locked_at`, `attempts_remaining`, `dedupe_key`).
 */
export function createSupabaseNotificationRepository(): NotificationRepository {
  return {
    async append(record): Promise<void> {
      const supabase = createAdminClient();
      const { error } = await supabase
        .from("notifications")
        .insert({
          id: record.id,
          ...rowFromRecord(record),
          created_at: record.createdAt,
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

    async listByPatient(patientId): Promise<NotificationRecord[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      if (error) {
        throw new AppError("UNAVAILABLE", "تعذّر تحميل الإشعارات.");
      }
      return ((data ?? []) as Row[]).map(toNotificationRecord);
    },

    async claimBatch(limit, nowIso, staleLockBeforeIso) {
      const supabase = createAdminClient();
      // Pending due rows plus sending rows whose lock is stale (crash recovery).
      const { data: pending, error: pendingError } = await supabase
        .from("notifications")
        .select("*")
        .eq("status", "pending")
        .or(`next_attempt_at.is.null,next_attempt_at.lte.${nowIso}`)
        .order("created_at", { ascending: true })
        .limit(limit);
      if (pendingError) {
        throw new AppError("UNAVAILABLE", "تعذّر حجز الإشعارات.");
      }

      let rows = (pending ?? []) as Row[];
      if (rows.length < limit) {
        const { data: stale } = await supabase
          .from("notifications")
          .select("*")
          .eq("status", "sending")
          .lte("locked_at", staleLockBeforeIso)
          .order("created_at", { ascending: true })
          .limit(limit - rows.length);
        rows = rows.concat((stale ?? []) as Row[]);
      }

      const claimed: NotificationRecord[] = [];
      for (const row of rows) {
        const record = toNotificationRecord(row);
        const nextAttempts = (record.attempts ?? 0) + 1;
        const { data: updated, error } = await supabase
          .from("notifications")
          .update({
            status: "sending",
            locked_at: nowIso,
            attempts: nextAttempts,
            updated_at: nowIso,
          })
          .eq("id", record.id)
          .eq("status", record.status)
          .select("*")
          .maybeSingle();
        if (error) continue;
        if (updated) claimed.push(toNotificationRecord(updated as Row));
      }
      return claimed;
    },

    async update(id, patch) {
      const supabase = createAdminClient();
      const { error } = await supabase
        .from("notifications")
        .update(patchToRow(patch))
        .eq("id", id);
      if (error) {
        throw new AppError("UNAVAILABLE", "تعذّر تحديث حالة الإشعار.");
      }
    },

    async findByDedupeKey(dedupeKey) {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("dedupe_key", dedupeKey)
        .maybeSingle();
      if (error) return undefined;
      return data ? toNotificationRecord(data as Row) : undefined;
    },
  };
}
