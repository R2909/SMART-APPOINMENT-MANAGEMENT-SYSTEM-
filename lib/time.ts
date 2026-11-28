import { addDays, differenceInMinutes } from "date-fns";
import {
  formatInTimeZone,
  fromZonedTime,
} from "date-fns-tz";

export { formatInTimeZone, fromZonedTime };

export const CLINIC_TIMEZONE =
  process.env.CLINIC_TIMEZONE || "Asia/Riyadh";
export const SECONDARY_TIMEZONE =
  process.env.SECONDARY_TIMEZONE || "Europe/Istanbul";
export const CLINIC_TIMEZONE_LABEL = "بتوقيت مكة المكرمة";
export const SECONDARY_TIMEZONE_LABEL = "بتوقيت تركيا";

export const CANCELLATION_CUTOFF_HOURS =
  Number(process.env.CANCELLATION_CUTOFF_HOURS) || 24;
export const LEAD_TIME_HOURS = Number(process.env.LEAD_TIME_HOURS) || 2;

export function clinicDateToUtc(date: string, time = "12:00"): Date {
  return fromZonedTime(`${date}T${time}:00`, CLINIC_TIMEZONE);
}

export function dateKey(date: Date = new Date()): string {
  return formatInTimeZone(date, CLINIC_TIMEZONE, "yyyy-MM-dd");
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function addDaysKey(key: string, days: number): string {
  return formatInTimeZone(
    addDays(clinicDateToUtc(key), days),
    CLINIC_TIMEZONE,
    "yyyy-MM-dd",
  );
}

export function formatTime(iso: string): string {
  return formatInTimeZone(new Date(iso), CLINIC_TIMEZONE, "HH:mm");
}

export function formatSecondaryTime(iso: string): string {
  return formatInTimeZone(new Date(iso), SECONDARY_TIMEZONE, "HH:mm");
}

export function intlLocale(locale = "ar"): string {
  if (locale === "tr") return "tr-TR";
  if (locale === "en") return "en-US";
  return "ar-u-nu-latn";
}

export function formatDateAr(
  iso: string,
  options: Intl.DateTimeFormatOptions = {},
  locale = "ar",
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: CLINIC_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...options,
  }).format(new Date(iso));
}

export function formatShortDate(iso: string, locale = "ar"): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: CLINIC_TIMEZONE,
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function weekdayName(locale: string, weekday: number): string {
  const base = Date.UTC(2024, 0, 7); // Sunday
  return new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(base + weekday * 86_400_000));
}

export function minutesUntil(iso: string): number {
  return differenceInMinutes(new Date(iso), new Date());
}

export function isPastCutoff(iso: string): boolean {
  return minutesUntil(iso) < CANCELLATION_CUTOFF_HOURS * 60;
}

export function overlaps(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return (
    new Date(aStart).getTime() < new Date(bEnd).getTime() &&
    new Date(aEnd).getTime() > new Date(bStart).getTime()
  );
}

export function isoAt(dateKeyValue: string, time: string): string {
  return clinicDateToUtc(dateKeyValue, time).toISOString();
}

export function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

export function weekdayOf(dateKeyValue: string): number {
  return clinicDateToUtc(dateKeyValue, "12:00").getUTCDay();
}

/* Compatibility helpers used by the static seed/services. */
export function addDaysToDateString(date: string, days: number): string {
  return addDaysKey(date, days);
}

export function getWeekday(date: string): number {
  return weekdayOf(date);
}

export function todayInClinic(now: Date = new Date()): string {
  return dateKey(now);
}

export function zonedDateTimeToDate(date: string, time: string): Date {
  return clinicDateToUtc(date, time);
}

export function eachDate(from: string, days: number): string[] {
  return Array.from({ length: days }, (_, index) =>
    addDaysKey(from, index),
  );
}

export function formatDateLabel(
  iso: string,
  options: Intl.DateTimeFormatOptions = {},
): string {
  return formatDateAr(iso, options);
}

export function timeStringToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function minutesToTimeString(minutes: number): string {
  const hours = Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0");
  const rest = (minutes % 60).toString().padStart(2, "0");
  return `${hours}:${rest}`;
}
