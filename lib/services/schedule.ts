import "server-only";

import type {
  AvailabilityException,
  AvailabilityRule,
  SessionUser,
} from "@/lib/domain/types";
import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import { newId } from "@/lib/domain/ids";
import { getRepositories } from "@/lib/container";
import { getDoctor } from "@/lib/services/catalog";
import { dateKey, formatTime, getWeekday } from "@/lib/time";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ScheduleRuleInput {
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes?: number;
  bufferMinutes?: number;
}

export interface ScheduleExceptionInput {
  date: string;
  isClosed: boolean;
  startTime?: string;
  endTime?: string;
  note?: string;
}

export interface UpdateScheduleInput {
  doctorId?: string;
  rules: ScheduleRuleInput[];
  exceptions?: ScheduleExceptionInput[];
}

export interface UpdateScheduleResult {
  doctorId: string;
  rules: AvailabilityRule[];
  exceptions: AvailabilityException[];
}

/**
 * Doctor (own schedule) or admin (any doctor) replaces the weekly rules and
 * optional date exceptions. Rules are stored as clinic-local weekday/time.
 */
export async function updateDoctorSchedule(
  actor: SessionUser,
  input: UpdateScheduleInput,
): Promise<ActionResult<UpdateScheduleResult>> {
  const doctorId =
    actor.role === "doctor" && actor.doctorId
      ? actor.doctorId
      : input.doctorId;

  if (!doctorId) {
    return fail("INVALID_INPUT", "يرجى تحديد الطبيب.");
  }
  if (actor.role === "doctor" && input.doctorId && input.doctorId !== actor.doctorId) {
    return fail("FORBIDDEN", "يمكنك تعديل جدولك فقط.");
  }
  if (actor.role !== "doctor" && actor.role !== "admin") {
    return fail("FORBIDDEN", "هذا الإجراء للطبيب أو الإدارة.");
  }
  if (!(await getDoctor(doctorId))) {
    return fail("NOT_FOUND", "الطبيب غير موجود.");
  }
  if (!Array.isArray(input.rules) || input.rules.length > 7) {
    return fail("INVALID_INPUT", "أرسل حتى 7 قواعد أسبوعية.");
  }

  const fieldErrors: Record<string, string> = {};
  const seen = new Set<number>();
  const rules: AvailabilityRule[] = [];

  input.rules.forEach((rule, index) => {
    const key = `rules.${index}`;
    if (
      !Number.isInteger(rule.weekday) ||
      rule.weekday < 0 ||
      rule.weekday > 6
    ) {
      fieldErrors[`${key}.weekday`] = "يوم الأسبوع غير صحيح.";
      return;
    }
    if (seen.has(rule.weekday)) {
      fieldErrors[`${key}.weekday`] = "يوجد أكثر من قاعدة لنفس اليوم.";
      return;
    }
    if (
      !TIME_PATTERN.test(rule.startTime) ||
      !TIME_PATTERN.test(rule.endTime)
    ) {
      fieldErrors[`${key}.startTime`] = "استخدم صيغة الوقت HH:mm.";
      return;
    }
    if (rule.startTime >= rule.endTime) {
      fieldErrors[`${key}.endTime`] = "وقت النهاية يجب أن يأتي بعد البداية.";
      return;
    }
    const slotMinutes = rule.slotMinutes ?? 30;
    const bufferMinutes = rule.bufferMinutes ?? 0;
    if (slotMinutes < 5 || slotMinutes > 240) {
      fieldErrors[`${key}.slotMinutes`] = "مدة الفترة غير صحيحة.";
      return;
    }
    if (bufferMinutes < 0 || bufferMinutes > 120) {
      fieldErrors[`${key}.bufferMinutes`] = "الفاصل الزمني غير صحيح.";
      return;
    }

    seen.add(rule.weekday);
    rules.push({
      doctorId,
      weekday: rule.weekday,
      startTime: rule.startTime,
      endTime: rule.endTime,
      slotMinutes,
      bufferMinutes,
    });
  });

  const exceptions: AvailabilityException[] = [];
  (input.exceptions ?? []).forEach((exception, index) => {
    const key = `exceptions.${index}`;
    if (!DATE_PATTERN.test(exception.date)) {
      fieldErrors[`${key}.date`] = "استخدم صيغة التاريخ YYYY-MM-DD.";
      return;
    }
    if (!exception.isClosed) {
      if (
        !exception.startTime ||
        !exception.endTime ||
        !TIME_PATTERN.test(exception.startTime) ||
        !TIME_PATTERN.test(exception.endTime) ||
        exception.startTime >= exception.endTime
      ) {
        fieldErrors[`${key}.startTime`] = "حدد فترة عمل صحيحة للاستثناء.";
        return;
      }
    }
    exceptions.push({
      id: newId("ex"),
      doctorId,
      date: exception.date,
      isClosed: exception.isClosed,
      ...(exception.isClosed
        ? {}
        : { startTime: exception.startTime, endTime: exception.endTime }),
      ...(exception.note ? { note: exception.note } : {}),
    });
  });

  if (Object.keys(fieldErrors).length > 0) {
    return fail("INVALID_INPUT", "راجع قواعد التوفر.", fieldErrors);
  }

  const repos = getRepositories();
  const exceptionsForCheck = input.exceptions
    ? exceptions
    : await repos.availability.listExceptions(doctorId);
  const conflicts = await findScheduleConflicts(
    doctorId,
    rules,
    exceptionsForCheck,
  );
  if (conflicts.length > 0) {
    return fail(
      "SCHEDULE_CONFLICTS",
      "أوقات العمل الجديدة تتعارض مع مواعيد قائمة. لم يتم استبدال القواعد الحالية.",
      undefined,
      { conflictingIds: conflicts },
    );
  }

  await repos.availability.replaceSchedule(
    doctorId,
    rules,
    input.exceptions ? exceptions : undefined,
  );
  const effectiveExceptions = await repos.availability.listExceptions(doctorId);

  return ok({ doctorId, rules, exceptions: effectiveExceptions });
}

/**
 * #14 conflict guard: returns ids of future pending/confirmed appointments that
 * would fall outside the proposed weekly rules and exceptions. Used before
 * `replaceSchedule` so a schedule edit can never orphan live appointments.
 */
export async function findScheduleConflicts(
  doctorId: string,
  rules: AvailabilityRule[],
  exceptions: AvailabilityException[],
  nowMs: number = Date.now(),
): Promise<string[]> {
  const appointments =
    await getRepositories().appointments.listActiveByDoctor(doctorId);
  const conflicts: string[] = [];
  for (const appointment of appointments) {
    if (
      appointment.status !== "pending" &&
      appointment.status !== "confirmed"
    ) {
      continue;
    }
    if (new Date(appointment.startAt).getTime() <= nowMs) continue;

    const day = dateKey(new Date(appointment.startAt));
    const startTime = formatTime(appointment.startAt);
    const endTime = formatTime(appointment.endAt);
    const weekday = getWeekday(day);
    const dayExceptions = exceptions.filter((item) => item.date === day);

    if (dayExceptions.some((item) => item.isClosed)) {
      conflicts.push(appointment.id);
      continue;
    }
    const coveredByRule = rules.some(
      (rule) =>
        rule.weekday === weekday &&
        rule.startTime <= startTime &&
        rule.endTime >= endTime,
    );
    const coveredByException = dayExceptions.some(
      (item) =>
        !item.isClosed &&
        item.startTime !== undefined &&
        item.endTime !== undefined &&
        item.startTime <= startTime &&
        item.endTime >= endTime,
    );
    if (!coveredByRule && !coveredByException) {
      conflicts.push(appointment.id);
    }
  }
  return conflicts;
}

export async function getDoctorSchedule(doctorId: string) {
  return {
    rules: (await getRepositories().availability.listRules(doctorId)).sort(
      (a, b) =>
        a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
    ),
    exceptions: (
      await getRepositories().availability.listExceptions(doctorId)
    ).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
