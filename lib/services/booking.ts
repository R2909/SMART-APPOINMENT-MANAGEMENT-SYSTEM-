import "server-only";

import type {
  Appointment,
  GenderPreference,
  SessionType,
  SessionUser,
} from "@/lib/domain/types";
import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import { isAppError } from "@/lib/domain/errors";
import { newId } from "@/lib/domain/ids";
import {
  CANCELLATION_CUTOFF_HOURS,
  isPastCutoff,
  todayKey,
} from "@/lib/time";
import { getRepositories } from "@/lib/container";
import {
  doctorOffersService,
  getDoctor,
  getService,
} from "@/lib/services/catalog";
import { getSlotsForDate } from "@/lib/services/availability";
import { publishAppointmentEvent } from "@/lib/services/events";

export interface CreateAppointmentInput {
  doctorId: string;
  serviceId: string;
  startAt: string;
  sessionType: SessionType;
  genderPreference: GenderPreference;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  reason?: string;
  idempotencyKey?: string;
}

function dateKeyFromIso(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.CLINIC_TIMEZONE || "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function validateCommon(input: CreateAppointmentInput) {
  const fieldErrors: Record<string, string> = {};
  if (!input.patientName?.trim() || input.patientName.trim().length < 2) {
    fieldErrors.patientName = "أدخل الاسم الكامل.";
  }
  if (
    !input.patientEmail?.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.patientEmail)
  ) {
    fieldErrors.patientEmail = "أدخل بريدًا إلكترونيًا صالحًا.";
  }
  if (!/^0?5\d{8}$/.test(input.patientPhone?.replace(/\s/g, "") ?? "")) {
    fieldErrors.patientPhone = "أدخل رقم جوال سعودي صالح (05xxxxxxxx).";
  }
  if (!["in_person", "online"].includes(input.sessionType)) {
    fieldErrors.sessionType = "اختر نوع الجلسة.";
  }
  if (!["any", "female", "male"].includes(input.genderPreference)) {
    fieldErrors.genderPreference = "اختر تفضيل الجنس.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return fail(
      "INVALID_INPUT",
      "راجع الحقول المطلوبة.",
      fieldErrors,
    );
  }
  return null;
}

async function assertSlotAvailable(
  doctorId: string,
  serviceId: string,
  startAt: string,
): Promise<ActionResult<true>> {
  const normalized = new Date(startAt).toISOString();
  const date = dateKeyFromIso(normalized);
  const slots = await getSlotsForDate(doctorId, serviceId, date);
  const slot = slots.find((item) => item.startAt === normalized);
  if (!slot) {
    return fail("OUTSIDE_AVAILABILITY", "الوقت المختار خارج أوقات العمل المتاحة.");
  }
  if (!slot.available) {
    return fail("SLOT_TAKEN", slot.reason ?? "هذا الموعد لم يعد متاحًا.");
  }
  return ok(true);
}

export async function createAppointment(
  input: CreateAppointmentInput,
  actor: SessionUser,
): Promise<ActionResult<Appointment>> {
  // Doctors administer their own schedule/appointments; booking is for
  // patients (including guests) and admins acting on their own behalf.
  if (actor.role === "doctor") {
    return fail("FORBIDDEN", "الأطباء لا ينشئون مواعيد من هذه الواجهة.");
  }

  const invalid = validateCommon(input);
  if (invalid) return invalid;

  const [doctor, service] = await Promise.all([
    getDoctor(input.doctorId),
    getService(input.serviceId),
  ]);
  if (!doctor || !service) {
    return fail("NOT_FOUND", "الطبيب أو الخدمة غير موجودة.");
  }
  if (!doctor.isActive || !service.isActive) {
    return fail("SERVICE_NOT_OFFERED", "هذه الخدمة غير متاحة حاليًا.");
  }
  if (!(await doctorOffersService(doctor.id, service.id))) {
    return fail("SERVICE_NOT_OFFERED", "هذا الطبيب لا يقدم الخدمة المختارة.");
  }
  if (!doctor.sessionTypes.includes(input.sessionType)) {
    return fail("SERVICE_NOT_OFFERED", "نوع الجلسة غير متاح لهذا الطبيب.");
  }

  const repos = getRepositories();
  const idempotencyKey = input.idempotencyKey?.trim();
  const normalizedStartAt = new Date(input.startAt).toISOString();
  const requestFingerprint = `${doctor.id}:${service.id}:${normalizedStartAt}`;

  // Fast idempotency replay before the slot check. Without this, a retry would
  // see its own appointment occupying the slot and fail with SLOT_TAKEN. The
  // repository still resolves the race atomically inside its critical section.
  if (idempotencyKey) {
    const existingRecord = await repos.idempotency.get(
      actor.id,
      idempotencyKey,
    );
    if (existingRecord) {
      if (existingRecord.fingerprint !== requestFingerprint) {
        return fail(
          "IDEMPOTENCY_KEY_REUSED",
          "تم استخدام مفتاح الطلب مسبقًا ببيانات مختلفة.",
        );
      }
      const existing = await repos.appointments.findById(
        existingRecord.appointmentId,
      );
      if (existing) return ok(existing);
    }
  }

  const slotCheck = await assertSlotAvailable(
    doctor.id,
    service.id,
    input.startAt,
  );
  if (!slotCheck.ok) return slotCheck;

  const startAt = normalizedStartAt;
  const endAt = new Date(
    new Date(startAt).getTime() + service.durationMin * 60_000,
  ).toISOString();

  const now = new Date().toISOString();
  const appointment: Appointment = {
    id: newId("a"),
    patientId: actor.id,
    patientName: input.patientName.trim(),
    patientEmail: input.patientEmail.trim().toLowerCase(),
    patientPhone: input.patientPhone.trim(),
    doctorId: doctor.id,
    serviceId: service.id,
    startAt,
    endAt,
    status: "pending",
    sessionType: input.sessionType,
    genderPreference: input.genderPreference,
    reason: input.reason?.trim() || undefined,
    idempotencyKey,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  let outcome;
  try {
    outcome = await repos.appointments.createIfSlotFree({
      appointment,
      ...(idempotencyKey
        ? {
            idempotency: {
              actorId: actor.id,
              key: idempotencyKey,
              fingerprint: requestFingerprint,
            },
          }
        : {}),
    });
  } catch (error) {
    if (isAppError(error)) {
      return fail(error.code, error.message, error.fieldErrors);
    }
    throw error;
  }

  if (outcome.type === "conflict") {
    if (outcome.code === "IDEMPOTENCY_KEY_REUSED") {
      return fail(
        "IDEMPOTENCY_KEY_REUSED",
        "تم استخدام مفتاح الطلب مسبقًا ببيانات مختلفة.",
      );
    }
    return fail("SLOT_TAKEN", "هذا الموعد لم يعد متاحًا. اختر وقتًا آخر.");
  }

  if (outcome.type === "replayed") {
    return ok(outcome.appointment);
  }

  await publishAppointmentEvent({
    type: "appointment.created",
    appointment: outcome.appointment,
    actorId: actor.id,
    actorName: actor.name,
  });

  return ok(outcome.appointment);
}

function canManage(
  appointment: Appointment,
  actor: SessionUser,
): boolean {
  if (actor.role === "admin") return true;
  if (actor.role === "doctor") return appointment.doctorId === actor.doctorId;
  return appointment.patientId === actor.id;
}

export async function cancelAppointment(
  appointmentId: string,
  actor: SessionUser,
  reason?: string,
): Promise<ActionResult<Appointment>> {
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (!canManage(appointment, actor)) {
    return fail("FORBIDDEN", "لا تملك صلاحية إلغاء هذا الموعد.");
  }
  // Idempotent: repeating a cancellation returns the current state without
  // emitting a duplicate event or notification.
  if (appointment.status === "cancelled") return ok(appointment);
  if (!["pending", "confirmed"].includes(appointment.status)) {
    return fail("INVALID_TRANSITION", "لا يمكن إلغاء هذا الموعد في حالته الحالية.");
  }
  if (actor.role === "patient" && isPastCutoff(appointment.startAt)) {
    return fail(
      "CUTOFF_PASSED",
      `يمكن الإلغاء حتى ${CANCELLATION_CUTOFF_HOURS} ساعة قبل الموعد.`,
    );
  }

  const updated: Appointment = {
    ...appointment,
    status: "cancelled",
    cancelledBy: actor.id,
    cancellationReason: reason?.trim() || undefined,
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };
  await repos.appointments.save(updated);

  await publishAppointmentEvent({
    type: "appointment.cancelled",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });

  return ok(updated);
}

/**
 * Admin and owning-doctor reschedules preserve an already-confirmed
 * appointment. Patient reschedules, and any move of a pending appointment,
 * return to pending for re-approval.
 */
function rescheduleStatus(
  appointment: Appointment,
  actor: SessionUser,
): Appointment["status"] {
  if (appointment.status !== "confirmed") return "pending";
  const isAdmin = actor.role === "admin";
  const isOwningDoctor =
    actor.role === "doctor" && appointment.doctorId === actor.doctorId;
  return isAdmin || isOwningDoctor ? "confirmed" : "pending";
}

export async function rescheduleAppointment(
  appointmentId: string,
  newStartAt: string,
  actor: SessionUser,
): Promise<ActionResult<Appointment>> {
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (!canManage(appointment, actor)) {
    return fail("FORBIDDEN", "لا تملك صلاحية تعديل هذا الموعد.");
  }
  if (!["pending", "confirmed"].includes(appointment.status)) {
    return fail("INVALID_TRANSITION", "لا يمكن تعديل هذا الموعد في حالته الحالية.");
  }
  if (actor.role === "patient" && isPastCutoff(appointment.startAt)) {
    return fail(
      "CUTOFF_PASSED",
      `يمكن التعديل حتى ${CANCELLATION_CUTOFF_HOURS} ساعة قبل الموعد.`,
    );
  }

  const check = await assertSlotAvailable(
    appointment.doctorId,
    appointment.serviceId,
    newStartAt,
  );
  if (!check.ok) return check;

  const service = await getService(appointment.serviceId);
  if (!service) return fail("NOT_FOUND", "الخدمة غير موجودة.");
  const startAt = new Date(newStartAt).toISOString();
  const endAt = new Date(
    new Date(startAt).getTime() + service.durationMin * 60_000,
  ).toISOString();

  const updated: Appointment = {
    ...appointment,
    startAt,
    endAt,
    status: rescheduleStatus(appointment, actor),
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };

  try {
    // The repository re-checks the target range atomically (per-doctor lock).
    await repos.appointments.save(updated);
  } catch (error) {
    if (isAppError(error) && error.code === "SLOT_TAKEN") {
      return fail("SLOT_TAKEN", "هذا الموعد لم يعد متاحًا. اختر وقتًا آخر.");
    }
    throw error;
  }

  await publishAppointmentEvent({
    type: "appointment.rescheduled",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });

  return ok(updated);
}

export async function approveAppointment(
  appointmentId: string,
  actor: SessionUser,
): Promise<ActionResult<Appointment>> {
  if (actor.role !== "admin") return fail("FORBIDDEN", "هذا الإجراء للإدارة فقط.");
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (appointment.status !== "pending") {
    return fail("INVALID_TRANSITION", "الموعد ليس بانتظار الموافقة.");
  }
  const updated: Appointment = {
    ...appointment,
    status: "confirmed",
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };
  await repos.appointments.save(updated);
  await publishAppointmentEvent({
    type: "appointment.approved",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });
  return ok(updated);
}

export async function rejectAppointment(
  appointmentId: string,
  actor: SessionUser,
  reason?: string,
): Promise<ActionResult<Appointment>> {
  if (actor.role !== "admin") return fail("FORBIDDEN", "هذا الإجراء للإدارة فقط.");
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (appointment.status !== "pending") {
    return fail("INVALID_TRANSITION", "الموعد ليس بانتظار الموافقة.");
  }
  const updated: Appointment = {
    ...appointment,
    status: "cancelled",
    cancelledBy: actor.id,
    cancellationReason: reason?.trim() || "رفض إداري",
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };
  await repos.appointments.save(updated);
  await publishAppointmentEvent({
    type: "appointment.rejected",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });
  return ok(updated);
}

export async function completeAppointment(
  appointmentId: string,
  actor: SessionUser,
): Promise<ActionResult<Appointment>> {
  if (actor.role !== "doctor" && actor.role !== "admin") {
    return fail("FORBIDDEN", "هذا الإجراء للطبيب أو الإدارة.");
  }
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (actor.role === "doctor" && appointment.doctorId !== actor.doctorId) {
    return fail("FORBIDDEN", "هذا الموعد ليس ضمن مواعيدك.");
  }
  if (appointment.status !== "confirmed") {
    return fail("INVALID_TRANSITION", "يمكن إكمال الموعد المؤكد فقط.");
  }
  const updated: Appointment = {
    ...appointment,
    status: "completed",
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };
  await repos.appointments.save(updated);
  await publishAppointmentEvent({
    type: "appointment.completed",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });
  return ok(updated);
}

export async function markNoShow(
  appointmentId: string,
  actor: SessionUser,
): Promise<ActionResult<Appointment>> {
  if (actor.role !== "doctor" && actor.role !== "admin") {
    return fail("FORBIDDEN", "هذا الإجراء للطبيب أو الإدارة.");
  }
  const repos = getRepositories();
  const appointment = await repos.appointments.findById(appointmentId);
  if (!appointment) return fail("NOT_FOUND", "لم يتم العثور على الموعد.");
  if (actor.role === "doctor" && appointment.doctorId !== actor.doctorId) {
    return fail("FORBIDDEN", "هذا الموعد ليس ضمن مواعيدك.");
  }
  if (appointment.status !== "confirmed") {
    return fail("INVALID_TRANSITION", "يمكن تسجيل عدم الحضور للموعد المؤكد فقط.");
  }
  const updated: Appointment = {
    ...appointment,
    status: "no_show",
    version: appointment.version + 1,
    updatedAt: new Date().toISOString(),
  };
  await repos.appointments.save(updated);
  await publishAppointmentEvent({
    type: "appointment.no_show",
    appointment: updated,
    actorId: actor.id,
    actorName: actor.name,
  });
  return ok(updated);
}

export function expiryHint(): string {
  return `سياسة الإلغاء: حتى ${CANCELLATION_CUTOFF_HOURS} ساعة قبل الموعد.`;
}

export function todayClinicKey(): string {
  return todayKey();
}
