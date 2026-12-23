"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import { getSession } from "@/lib/auth/session";
import { completeAppointment, markNoShow } from "@/lib/services/booking";
import {
  updateDoctorSchedule,
  type UpdateScheduleInput,
  type UpdateScheduleResult,
} from "@/lib/services/schedule";
import { updateDoctorProfile } from "@/lib/services/doctor-profile";
import {
  appointmentIdInputSchema,
  updateAvailabilitySchema,
  updateDoctorProfileSchema,
  type UpdateDoctorProfileInput,
} from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

function revalidateDoctor() {
  revalidatePath("/doctor");
  revalidatePath("/doctor/appointments");
  revalidatePath("/admin/appointments");
}

function appointmentIdFrom(value: string | { appointmentId: string }): string {
  return typeof value === "string" ? value : value.appointmentId;
}

export async function updateAvailabilityAction(
  input: UpdateScheduleInput,
): Promise<ActionResult<UpdateScheduleResult>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(updateAvailabilitySchema, input);
  if (!parsed.ok) return parsed.result;

  const result = await updateDoctorSchedule(user, parsed.data as UpdateScheduleInput);
  if (!result.ok) return result;
  revalidatePath("/doctor/schedule");
  revalidatePath("/doctor");
  revalidatePath("/book");
  revalidatePath("/admin");
  return result;
}

export async function updateDoctorProfileAction(
  input: UpdateDoctorProfileInput,
) {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(updateDoctorProfileSchema, input);
  if (!parsed.ok) return parsed.result;

  const result = await updateDoctorProfile(user, parsed.data);
  if (!result.ok) return result;
  revalidatePath("/doctor/profile");
  revalidatePath("/doctor");
  revalidatePath("/doctors");
  if (user.doctorId) revalidatePath(`/doctors/${user.doctorId}`);
  return result;
}

export async function completeAppointmentAction(
  appointmentId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(appointmentIdInputSchema, appointmentId);
  if (!parsed.ok) return parsed.result;

  const result = await completeAppointment(
    appointmentIdFrom(parsed.data),
    user,
  );
  if (!result.ok) return result;
  revalidateDoctor();
  return ok({ id: result.data.id });
}

export async function noShowAppointmentAction(
  appointmentId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (!user) return fail("UNAUTHENTICATED", "يجب تسجيل الدخول.");

  const parsed = parseAction(appointmentIdInputSchema, appointmentId);
  if (!parsed.ok) return parsed.result;

  const result = await markNoShow(appointmentIdFrom(parsed.data), user);
  if (!result.ok) return result;
  revalidateDoctor();
  return ok({ id: result.data.id });
}
