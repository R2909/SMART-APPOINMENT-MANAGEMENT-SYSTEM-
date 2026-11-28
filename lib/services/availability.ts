import "server-only";

import type {
  AvailabilityDay,
  AvailabilityException,
  Service,
  TimeSlot,
} from "@/lib/domain/types";
import {
  CLINIC_TIMEZONE,
  LEAD_TIME_HOURS,
  addDaysKey,
  clinicDateToUtc,
  formatDateAr,
  formatSecondaryTime,
  formatTime,
  overlaps,
  todayKey,
  weekdayOf,
} from "@/lib/time";
import { getRepositories } from "@/lib/container";

function isBlocked(
  exceptions: AvailabilityException[],
  date: string,
  start: string,
  end: string,
): boolean {
  return exceptions.some((exception) => {
    if (exception.kind === "extra") return false;
    if (exception.isClosed) return true;
    if (!exception.startTime || !exception.endTime) return true;
    const blockStart = clinicDateToUtc(date, exception.startTime).toISOString();
    const blockEnd = clinicDateToUtc(date, exception.endTime).toISOString();
    return overlaps(start, end, blockStart, blockEnd);
  });
}

export async function getSlotsForDate(
  doctorId: string,
  serviceId: string,
  date: string,
): Promise<TimeSlot[]> {
  const repos = getRepositories();
  const [doctor, service, offersService] = await Promise.all([
    repos.catalog.getDoctor(doctorId),
    repos.catalog.getService(serviceId),
    repos.catalog.doctorOffersService(doctorId, serviceId),
  ]);
  if (!doctor || !doctor.isActive || !service || !service.isActive) return [];
  if (!offersService) return [];

  const weekday = weekdayOf(date);
  // Public availability must never read other patients' appointment rows.
  // The port exposes time-only busy ranges; Supabase implements it through the
  // `busy_ranges` SECURITY DEFINER function, static via the in-memory store.
  const dayStartIso = clinicDateToUtc(date, "00:00").toISOString();
  const dayEndIso = clinicDateToUtc(addDaysKey(date, 1), "00:00").toISOString();
  const [allRules, exceptions, busyRanges] = await Promise.all([
    repos.availability.listRules(doctorId, weekday),
    repos.availability.listExceptions(doctorId, date),
    repos.availability.listBusyRanges(doctorId, dayStartIso, dayEndIso),
  ]);

  const rules = allRules;
  if (rules.length === 0) return [];
  const now = Date.now();
  const leadCutoff = now + LEAD_TIME_HOURS * 60 * 60 * 1000;
  const slots: TimeSlot[] = [];

  for (const rule of rules) {
    const dayStart = clinicDateToUtc(date, rule.startTime).getTime();
    const dayEnd = clinicDateToUtc(date, rule.endTime).getTime();
    const stepMs = (service.durationMin + rule.bufferMinutes) * 60_000;
    const durationMs = service.durationMin * 60_000;

    for (
      let cursor = dayStart;
      cursor + durationMs <= dayEnd;
      cursor += Math.max(stepMs, durationMs + 60_000)
    ) {
      const startAt = new Date(cursor).toISOString();
      const endAt = new Date(cursor + durationMs).toISOString();
      let available = true;
      let reason: string | undefined;

      if (cursor < leadCutoff) {
        available = false;
        reason = "قريب جدًا أو مضى وقته";
      } else if (isBlocked(exceptions, date, startAt, endAt)) {
        available = false;
        reason = "فترة محجوبة";
      } else if (
        busyRanges.some((range) =>
          overlaps(startAt, endAt, range.startAt, range.endAt),
        )
      ) {
        available = false;
        reason = "محجوز";
      }

      const label = formatTime(startAt);
      const secondaryLabel = formatSecondaryTime(startAt);
      slots.push({
        startAt,
        endAt,
        label,
        secondaryLabel: secondaryLabel === label ? "" : secondaryLabel,
        available,
        reason,
      });
    }
  }

  return slots.sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );
}

export async function getAvailability(
  doctorId: string,
  serviceId: string,
  fromDate = todayKey(),
  days = 14,
): Promise<AvailabilityDay[]> {
  const result: AvailabilityDay[] = [];
  for (let index = 0; index < days; index += 1) {
    const date = addDaysKey(fromDate, index);
    const slots = await getSlotsForDate(doctorId, serviceId, date);
    if (slots.length === 0) continue;
    result.push({
      date,
      label: formatDateAr(clinicDateToUtc(date).toISOString(), {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
      slots,
    });
  }
  return result;
}

export async function getNextAvailableSlot(
  doctorId: string,
  serviceId: string,
): Promise<TimeSlot | undefined> {
  // Walk day by day and stop at the first free slot. This avoids generating
  // three weeks of slots (and three weeks of queries in Supabase mode) just to
  // label a doctor card on the home page.
  const start = todayKey();
  for (let index = 0; index < 21; index += 1) {
    const slots = await getSlotsForDate(
      doctorId,
      serviceId,
      addDaysKey(start, index),
    );
    const slot = slots.find((item) => item.available);
    if (slot) return slot;
  }
  return undefined;
}

export function formatSlotDay(iso: string, locale = "ar"): string {
  return formatDateAr(
    iso,
    {
      weekday: "long",
      day: "numeric",
      month: "long",
    },
    locale,
  );
}

export function clinicLabel(): string {
  return CLINIC_TIMEZONE;
}

export function serviceDurationLabel(service: Service): string {
  return `${service.durationMin} دقيقة`;
}
