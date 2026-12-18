"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import {
  ApproveAppointmentCommand,
  RejectAppointmentCommand,
} from "@/lib/commands/appointment-commands";
import {
  CommandInvoker,
  type Command,
  type CommandOutcome,
} from "@/lib/commands/command";
import type { Appointment } from "@/lib/domain/types";
import { getSession } from "@/lib/auth/session";
import {
  approveAppointment,
  cancelAppointment,
  rejectAppointment,
} from "@/lib/services/booking";
import {
  toggleDoctorActive,
  toggleServiceActive,
} from "@/lib/services/admin";
import {
  appointmentIdInputSchema,
  bulkReviewAppointmentsSchema,
  cancelAppointmentSchema,
  rejectAppointmentSchema,
  toggleDoctorSchema,
  toggleServiceSchema,
} from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

function revalidateAdmin() {
  revalidatePath("/admin");
  revalidatePath("/admin/appointments");
  revalidatePath("/admin/doctors");
  revalidatePath("/admin/services");
  revalidatePath("/appointments");
}

function appointmentIdFrom(value: string | { appointmentId: string }): string {
  return typeof value === "string" ? value : value.appointmentId;
}

export async function approveAppointmentAction(
  appointmentId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(appointmentIdInputSchema, appointmentId);
  if (!parsed.ok) return parsed.result;

  const result = await approveAppointment(
    appointmentIdFrom(parsed.data),
    user,
  );
  if (!result.ok) return result;
  revalidateAdmin();
  return ok({ id: result.data.id });
}

export async function rejectAppointmentAction(
  appointmentId: string,
  reason?: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(rejectAppointmentSchema, {
    appointmentId,
    ...(reason !== undefined ? { reason } : {}),
  });
  if (!parsed.ok) return parsed.result;

  const result = await rejectAppointment(
    parsed.data.appointmentId,
    user,
    parsed.data.reason,
  );
  if (!result.ok) return result;
  revalidateAdmin();
  return ok({ id: result.data.id });
}

export async function adminCancelAppointmentAction(
  appointmentId: string,
  reason?: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(cancelAppointmentSchema, {
    appointmentId,
    ...(reason !== undefined ? { reason } : {}),
  });
  if (!parsed.ok) return parsed.result;

  const id =
    typeof parsed.data === "string"
      ? parsed.data
      : parsed.data.appointmentId;
  const cancelReason =
    typeof parsed.data === "string" ? undefined : parsed.data.reason;

  const result = await cancelAppointment(id, user, cancelReason);
  if (!result.ok) return result;
  revalidateAdmin();
  return ok({ id: result.data.id });
}

/** Brief-compatible alias for admin cancellation. */
export async function adminCancelAction(
  appointmentId: string,
  reason?: string,
): Promise<ActionResult<{ id: string }>> {
  return adminCancelAppointmentAction(appointmentId, reason);
}

export interface BulkReviewPendingAppointmentsInput {
  appointmentIds: string[];
  decision: "approve" | "reject";
  reason?: string;
}

export interface BulkReviewAppointmentResult {
  appointmentId: string;
  ok: boolean;
  status?: string;
  code?: string;
  message?: string;
}

function appointmentIdFromCommandId(commandId: string): string {
  const separator = commandId.indexOf(":");
  return separator === -1 ? commandId : commandId.slice(separator + 1);
}

function mapBulkReviewOutcome(
  outcome: CommandOutcome<ActionResult<Appointment>>,
): BulkReviewAppointmentResult {
  const appointmentId = appointmentIdFromCommandId(outcome.id);
  if (!outcome.ok || outcome.value === undefined) {
    return {
      appointmentId,
      ok: false,
      code: "UNAVAILABLE",
      message: "تعذّر تنفيذ الإجراء.",
    };
  }
  const result = outcome.value;
  if (!result.ok) {
    return {
      appointmentId,
      ok: false,
      code: result.error.code,
      message: result.error.message,
    };
  }
  return { appointmentId, ok: true, status: result.data.status };
}

/**
 * Bulk admin review of pending appointments (GoF Command).
 *
 * Each appointment id becomes a deferred command object; the invoker runs them
 * sequentially and captures failures so one invalid appointment does not abort
 * the rest. Outcomes are always returned per appointment (partial success).
 */
export async function bulkReviewPendingAppointmentsAction(
  input: BulkReviewPendingAppointmentsInput,
): Promise<ActionResult<{ results: BulkReviewAppointmentResult[] }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");
  if (user.role !== "admin") {
    return fail("FORBIDDEN", "هذا الإجراء متاح للإدارة فقط.");
  }

  const parsed = parseAction(bulkReviewAppointmentsSchema, input);
  if (!parsed.ok) return parsed.result;

  const commands: Command<ActionResult<Appointment>>[] =
    parsed.data.appointmentIds.map((appointmentId) =>
      parsed.data.decision === "approve"
        ? new ApproveAppointmentCommand({ appointmentId, actor: user })
        : new RejectAppointmentCommand({
            appointmentId,
            actor: user,
            ...(parsed.data.reason !== undefined
              ? { reason: parsed.data.reason }
              : {}),
          }),
    );

  const outcomes = await new CommandInvoker().executeAll(commands);
  const results = outcomes.map(mapBulkReviewOutcome);
  revalidateAdmin();
  return ok({ results });
}

export async function toggleDoctorActiveAction(
  doctorId: string,
): Promise<ActionResult<{ isActive: boolean }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(toggleDoctorSchema, doctorId);
  if (!parsed.ok) return parsed.result;

  const value =
    typeof parsed.data === "string"
      ? { doctorId: parsed.data, isActive: undefined }
      : parsed.data;

  const result = await toggleDoctorActive(user, value.doctorId, value.isActive);
  if (!result.ok) return result;
  revalidateAdmin();
  return ok({ isActive: result.data.isActive });
}

export async function toggleServiceActiveAction(
  serviceId: string,
): Promise<ActionResult<{ isActive: boolean }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(toggleServiceSchema, serviceId);
  if (!parsed.ok) return parsed.result;

  const value =
    typeof parsed.data === "string"
      ? { serviceId: parsed.data, isActive: undefined }
      : parsed.data;

  const result = await toggleServiceActive(
    user,
    value.serviceId,
    value.isActive,
  );
  if (!result.ok) return result;
  revalidateAdmin();
  return ok({ isActive: result.data.isActive });
}
