import "server-only";

import { AppError } from "@/lib/domain/errors";
import type {
  AvailabilityException,
  AvailabilityRule,
} from "@/lib/domain/types";
import {
  toException,
  toRule,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type { AvailabilityRepository } from "@/lib/repositories/ports";
import { createClient } from "@/lib/supabase/server";

function fail(): never {
  throw new AppError(
    "UNAVAILABLE",
    "تعذّر تحميل أو حفظ أوقات العمل. حاول مرة أخرى.",
  );
}

export function createSupabaseAvailabilityRepository(): AvailabilityRepository {
  return {
    async listRules(doctorId, weekday): Promise<AvailabilityRule[]> {
      const supabase = await createClient();
      let query = supabase
        .from("availability_rules")
        .select("*")
        .eq("doctor_id", doctorId)
        .eq("is_active", true);
      if (weekday !== undefined) query = query.eq("weekday", weekday);
      const { data, error } = await query
        .order("weekday", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) fail();
      return ((data ?? []) as Row[]).map(toRule);
    },

    async listExceptions(doctorId, date): Promise<AvailabilityException[]> {
      const supabase = await createClient();
      let query = supabase
        .from("availability_exceptions")
        .select("*")
        .eq("doctor_id", doctorId);
      if (date) query = query.eq("date", date);
      const { data, error } = await query.order("date", { ascending: true });
      if (error) fail();
      return ((data ?? []) as Row[]).map(toException);
    },

    async listBusyRanges(
      doctorId,
      from,
      to,
    ): Promise<{ startAt: string; endAt: string }[]> {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("busy_ranges", {
        p_doctor_id: doctorId,
        p_from: from,
        p_to: to,
      });
      if (error) fail();
      return ((data ?? []) as Row[]).map((row) => ({
        startAt: String(row.start_at),
        endAt: String(row.end_at),
      }));
    },

    async replaceSchedule(doctorId, rules, exceptions): Promise<void> {
      const supabase = await createClient();
      const { error } = await supabase.rpc("replace_doctor_schedule", {
        p_doctor_id: doctorId,
        p_rules: rules.map((rule) => ({
          weekday: rule.weekday,
          start_time: rule.startTime,
          end_time: rule.endTime,
          slot_minutes: rule.slotMinutes,
          buffer_minutes: rule.bufferMinutes,
        })),
        p_exceptions:
          exceptions === undefined
            ? null
            : exceptions.map((exception) => ({
                date: exception.date,
                kind: exception.kind ?? "block",
                start_time: exception.startTime ?? null,
                end_time: exception.endTime ?? null,
                is_closed: exception.isClosed ?? false,
                reason: exception.reason ?? null,
                note: exception.note ?? null,
              })),
      });
      if (error) fail();
    },
  };
}
