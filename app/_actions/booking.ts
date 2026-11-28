"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import type { TimeSlot } from "@/lib/domain/types";
import { getSession } from "@/lib/auth/session";
import { getSlotsForDate } from "@/lib/services/availability";
import {
  cancelAppointment,
  createAppointment,
  rescheduleAppointment,
  type CreateAppointmentInput,
} from "@/lib/services/booking";
import {
  cancelAppointmentSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
} from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

function revalidateAppointments() {
  revalidatePath("/appointments");
  revalidatePath("/doctor");
  revalidatePath("/admin");
  revalidatePath("/admin/appointments");
}

export async function createAppointmentAction(
  input: CreateAppointmentInput,
): Promise<ActionResult<{ id: string; status: string }>> {
  const user = await getSession();
  if (!user) {
    return fail("UNAUTHENTICATED", "يجب تسجيل الدخول أو المتابعة كضيف.");
  }

  const parsed = parseAction(createAppointmentSchema, input);
  if (!parsed.ok) return parsed.result;

  const result = await createAppointment(input, user);
  if (!result.ok) return result;
  revalidateAppointments();
  return ok({ id: result.data.id, status: result.data.status });
}

export async function getAvailabilityAction(
  doctorId: string,
  serviceId: string,
  date: string,
): Promise<ActionResult<TimeSlot[]>> {
  if (!doctorId || !serviceId || !date) {
    return fail("INVALID_INPUT", "بيانات غير مكتملة.");
  }
  return ok(await getSlotsForDate(doctorId, serviceId, date));
}

export async function cancelAppointmentAction(
  appointmentId: string,
  reason?: string,
): Promise<ActionResult<{ id: string; status: string }>> {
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
  revalidateAppointments();
  return ok({ id: result.data.id, status: result.data.status });
}

export async function rescheduleAppointmentAction(
  appointmentId: string,
  newStartAt: string,
): Promise<ActionResult<{ id: string; status: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(rescheduleAppointmentSchema, {
    appointmentId,
    startAt: newStartAt,
  });
  if (!parsed.ok) return parsed.result;

  const result = await rescheduleAppointment(
    parsed.data.appointmentId,
    parsed.data.startAt,
    user,
  );
  if (!result.ok) return result;
  revalidateAppointments();
  return ok({ id: result.data.id, status: result.data.status });
}
