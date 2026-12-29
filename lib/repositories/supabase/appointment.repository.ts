import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { Appointment } from "@/lib/domain/types";
import {
  toAppointment,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type {
  AppointmentRepository,
  CreateAppointmentCommand,
  CreateAppointmentOutcome,
  IdempotencyRepository,
} from "@/lib/repositories/ports";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

interface SupabaseError {
  message: string;
  code?: string;
}

function mapRpcError(error: SupabaseError): never {
  const message = error.message;
  if (message.includes("SLOT_TAKEN")) throw new AppError("SLOT_TAKEN");
  if (message.includes("IDEMPOTENCY_KEY_REUSED")) {
    throw new AppError("IDEMPOTENCY_KEY_REUSED");
  }
  if (message.includes("CUTOFF_PASSED")) throw new AppError("CUTOFF_PASSED");
  if (message.includes("INVALID_TRANSITION")) {
    throw new AppError("INVALID_TRANSITION");
  }
  if (message.includes("FORBIDDEN")) throw new AppError("FORBIDDEN");
  if (message.includes("NOT_FOUND")) throw new AppError("NOT_FOUND");
  if (message.includes("SERVICE_NOT_OFFERED")) {
    throw new AppError("SERVICE_NOT_OFFERED");
  }
  if (message.includes("DOCTOR_INACTIVE")) {
    throw new AppError("DOCTOR_INACTIVE");
  }
  if (message.includes("SERVICE_INACTIVE")) {
    throw new AppError("SERVICE_INACTIVE");
  }
  if (message.includes("UNAUTHENTICATED")) throw new AppError("UNAUTHENTICATED");
  if (
    message.includes("OUTSIDE_AVAILABILITY") ||
    message.includes("INVALID_SLOT")
  ) {
    throw new AppError("INVALID_SLOT");
  }
  if (message.includes("LEAD_TIME") || message.includes("PAST_SLOT")) {
    throw new AppError("PAST_SLOT");
  }
  throw new AppError(
    "UNAVAILABLE",
    "تعذّر إتمام العملية في قاعدة البيانات. حاول مرة أخرى.",
  );
}

function firstRow(data: unknown): Row | null {
  if (!data) return null;
  if (Array.isArray(data)) return (data[0] as Row | undefined) ?? null;
  return data as Row;
}

export function createSupabaseAppointmentRepository(
  idempotency: IdempotencyRepository,
): AppointmentRepository {
  return {
    async findById(appointmentId): Promise<Appointment | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("id", appointmentId)
        .maybeSingle();
      if (error) mapRpcError(error);
      return data ? toAppointment(data as Row) : undefined;
    },

    async listByPatient(patientId): Promise<Appointment[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("patient_id", patientId)
        .order("start_at", { ascending: true });
      if (error) mapRpcError(error);
      return ((data ?? []) as Row[]).map(toAppointment);
    },

    async listByDoctor(doctorId): Promise<Appointment[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("doctor_id", doctorId)
        .order("start_at", { ascending: true });
      if (error) mapRpcError(error);
      return ((data ?? []) as Row[]).map(toAppointment);
    },

    async listAll(): Promise<Appointment[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .order("start_at", { ascending: false });
      if (error) mapRpcError(error);
      return ((data ?? []) as Row[]).map(toAppointment);
    },

    async listAllForWorker(): Promise<Appointment[]> {
      // Cron has no user session; anon requests are denied by table grants
      // (0005_rls.sql: appointments has SELECT for authenticated only).
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .order("start_at", { ascending: false });
      if (error) mapRpcError(error);
      return ((data ?? []) as Row[]).map(toAppointment);
    },

    async listActiveByDoctor(doctorId): Promise<Appointment[]> {
      const supabase = await createClient();
      // Mirror private.blocks_slot(status, expires_at): a stale pending hold no
      // longer occupies its slot, so it must not appear in the active list.
      // Confirmed/completed/no_show rows always have expires_at = null (0010
      // trigger), hence the status branch.
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("doctor_id", doctorId)
        .neq("status", "cancelled")
        .or(`status.neq.pending,expires_at.is.null,expires_at.gt."${nowIso}"`)
        .order("start_at", { ascending: true });
      if (error) mapRpcError(error);
      return ((data ?? []) as Row[]).map(toAppointment);
    },

    async expireStalePending(limit): Promise<number> {
      // public.expire_stale_appointments is granted to service_role only
      // (migration 0010), so this privileged write uses the admin client.
      // Deliberately not part of a request session: the cron route calls it.
      const supabase = createAdminClient();
      const { data, error } = await supabase.rpc("expire_stale_appointments", {
        p_limit: limit,
      });
      if (error) {
        throw new AppError(
          "UNAVAILABLE",
          "تعذّر تنفيذ تنظيف الحجوزات المنتهية.",
        );
      }
      const swept = typeof data === "number" ? data : Number(data ?? 0);
      return Number.isFinite(swept) ? swept : 0;
    },

    async createIfSlotFree(
      command: CreateAppointmentCommand,
    ): Promise<CreateAppointmentOutcome> {
      const { appointment, idempotency: request } = command;

      // Fast replay path: the RPC still enforces uniqueness, but we can return
      // the original row without a round trip when the fingerprint matches.
      if (request) {
        const existingRecord = await idempotency.get(
          request.actorId,
          request.key,
        );
        if (existingRecord) {
          if (existingRecord.fingerprint !== request.fingerprint) {
            return {
              type: "conflict",
              code: "IDEMPOTENCY_KEY_REUSED",
            };
          }
          const existing = await this.findById(existingRecord.appointmentId);
          if (existing) return { type: "replayed", appointment: existing };
        }
      }

      const supabase = await createClient();
      const { data, error } = await supabase.rpc("book_appointment", {
        p_doctor_id: appointment.doctorId,
        p_service_id: appointment.serviceId,
        p_start_at: appointment.startAt,
        p_session_type: appointment.sessionType,
        p_gender_preference: appointment.genderPreference,
        p_reason: appointment.reason ?? null,
        p_idempotency_key: request?.key ?? null,
        p_request_fingerprint: request?.fingerprint ?? null,
      });

      if (error) {
        if (error.message.includes("SLOT_TAKEN")) {
          return { type: "conflict", code: "SLOT_TAKEN" };
        }
        if (error.message.includes("IDEMPOTENCY_KEY_REUSED")) {
          return { type: "conflict", code: "IDEMPOTENCY_KEY_REUSED" };
        }
        mapRpcError(error);
      }

      const row = firstRow(data);
      if (!row) {
        throw new AppError(
          "UNAVAILABLE",
          "لم تُرجع قاعدة البيانات بيانات الموعد.",
        );
      }
      return { type: "created", appointment: toAppointment(row) };
    },

    async save(appointment): Promise<Appointment> {
      const current = await this.findById(appointment.id);
      if (!current) throw new AppError("NOT_FOUND");

      const supabase = await createClient();
      const timeChanged =
        current.startAt !== appointment.startAt ||
        current.endAt !== appointment.endAt;

      let data: unknown = null;
      let error: SupabaseError | null = null;

      if (timeChanged) {
        ({ data, error } = await supabase.rpc("reschedule_appointment", {
          p_appointment_id: appointment.id,
          p_start_at: appointment.startAt,
        }));
      } else if (appointment.status === "cancelled") {
        if (
          current.status === "pending" &&
          appointment.cancellationReason === "رفض إداري"
        ) {
          ({ data, error } = await supabase.rpc("reject_appointment", {
            p_appointment_id: appointment.id,
            p_reason: appointment.cancellationReason ?? null,
          }));
        } else {
          ({ data, error } = await supabase.rpc("cancel_appointment", {
            p_appointment_id: appointment.id,
            p_reason: appointment.cancellationReason ?? null,
          }));
        }
      } else if (appointment.status === "confirmed") {
        ({ data, error } = await supabase.rpc("approve_appointment", {
          p_appointment_id: appointment.id,
        }));
      } else if (appointment.status === "completed") {
        ({ data, error } = await supabase.rpc("complete_appointment", {
          p_appointment_id: appointment.id,
        }));
      } else if (appointment.status === "no_show") {
        ({ data, error } = await supabase.rpc("mark_no_show", {
          p_appointment_id: appointment.id,
        }));
      } else {
        // No supported transition; return the current row rather than guessing.
        return current;
      }

      if (error) mapRpcError(error);
      const row = firstRow(data);
      return row ? toAppointment(row) : appointment;
    },
  };
}
