/**
 * Pure draft logic for the doctor availability editor.
 *
 * Kept free of service/repository/container imports so it can run in a client
 * component and in unit tests. The server action remains the authority: this
 * module only mirrors `lib/services/schedule.ts:48-157` validation rules to give
 * fast feedback before the round-trip.
 */

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_START = "09:00";
const DEFAULT_END = "17:00";
const DEFAULT_SLOT = 30;
const DEFAULT_BUFFER = 0;

export interface RuleDraft {
  weekday: number;
  enabled: boolean;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
}

export interface ExceptionDraft {
  /** Stable local id used for React keys and error mapping. */
  id: string;
  date: string;
  isClosed: boolean;
  startTime: string;
  endTime: string;
  note: string;
}

export interface RuleLike {
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
}

export interface ExceptionLike {
  date: string;
  isClosed?: boolean;
  startTime?: string;
  endTime?: string;
  note?: string;
}

export interface SchedulePayload {
  rules: {
    weekday: number;
    startTime: string;
    endTime: string;
    slotMinutes: number;
    bufferMinutes: number;
  }[];
  exceptions: {
    date: string;
    isClosed: boolean;
    startTime?: string;
    endTime?: string;
    note?: string;
  }[];
  /** Sent rule index -> weekday, used to map server field errors back. */
  ruleOrder: number[];
  /** Sent exception index -> draft id, used to map server field errors back. */
  exceptionOrder: string[];
}

export interface DraftValidation {
  ok: boolean;
  /** Keyed `rules.<weekday>.<field>`, `exceptions.<id>.<field>` or `form`. */
  errors: Record<string, string>;
}

export interface ScheduleDiff {
  added: number[];
  removed: number[];
  changed: number[];
  unchanged: number[];
  exceptionsAdded: number;
  exceptionsRemoved: number;
  exceptionsChanged: boolean;
  hasChanges: boolean;
}

/**
 * The DB allows several rules per weekday historically, but the editor (and the
 * service) support exactly one rule per weekday; the first wins on prefill.
 */
export function buildWeek(rules: RuleLike[]): RuleDraft[] {
  const byWeekday = new Map<number, RuleLike>();
  for (const rule of rules) {
    if (!byWeekday.has(rule.weekday)) byWeekday.set(rule.weekday, rule);
  }
  return WEEKDAYS.map((weekday) => {
    const rule = byWeekday.get(weekday);
    return {
      weekday,
      enabled: Boolean(rule),
      startTime: rule?.startTime ?? DEFAULT_START,
      endTime: rule?.endTime ?? DEFAULT_END,
      slotMinutes: rule?.slotMinutes ?? DEFAULT_SLOT,
      bufferMinutes: rule?.bufferMinutes ?? DEFAULT_BUFFER,
    };
  });
}

export function buildExceptions(exceptions: ExceptionLike[]): ExceptionDraft[] {
  return [...exceptions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((exception, index) => ({
      id: `draft-${index}`,
      date: exception.date,
      isClosed: exception.isClosed ?? false,
      startTime: exception.startTime ?? DEFAULT_START,
      endTime: exception.endTime ?? DEFAULT_END,
      note: exception.note ?? "",
    }));
}

export function validateDraft(
  week: RuleDraft[],
  exceptions: ExceptionDraft[],
): DraftValidation {
  const errors: Record<string, string> = {};
  const enabled = week.filter((rule) => rule.enabled);

  if (enabled.length === 0) {
    errors.form = "أضف يوم عمل واحدًا على الأقل قبل الحفظ.";
  }

  for (const rule of enabled) {
    const key = `rules.${rule.weekday}`;
    if (!TIME_PATTERN.test(rule.startTime)) {
      errors[`${key}.startTime`] = "استخدم صيغة الوقت HH:mm.";
    }
    if (!TIME_PATTERN.test(rule.endTime)) {
      errors[`${key}.endTime`] = "استخدم صيغة الوقت HH:mm.";
    }
    if (
      TIME_PATTERN.test(rule.startTime) &&
      TIME_PATTERN.test(rule.endTime) &&
      rule.startTime >= rule.endTime
    ) {
      errors[`${key}.endTime`] = "وقت النهاية يجب أن يأتي بعد البداية.";
    }
    if (
      !Number.isInteger(rule.slotMinutes) ||
      rule.slotMinutes < 5 ||
      rule.slotMinutes > 240
    ) {
      errors[`${key}.slotMinutes`] = "مدة الجلسة بين 5 و240 دقيقة.";
    }
    if (
      !Number.isInteger(rule.bufferMinutes) ||
      rule.bufferMinutes < 0 ||
      rule.bufferMinutes > 120
    ) {
      errors[`${key}.bufferMinutes`] = "الفاصل بين 0 و120 دقيقة.";
    }
  }

  const seenDates = new Set<string>();
  for (const exception of exceptions) {
    const key = `exceptions.${exception.id}`;
    if (!DATE_PATTERN.test(exception.date)) {
      errors[`${key}.date`] = "اختر تاريخًا صحيحًا (YYYY-MM-DD).";
    } else if (seenDates.has(exception.date)) {
      errors[`${key}.date`] = "يوجد استثناء آخر لنفس التاريخ.";
    } else {
      seenDates.add(exception.date);
    }

    if (!exception.isClosed) {
      if (!TIME_PATTERN.test(exception.startTime)) {
        errors[`${key}.startTime`] = "استخدم صيغة الوقت HH:mm.";
      }
      if (!TIME_PATTERN.test(exception.endTime)) {
        errors[`${key}.endTime`] = "استخدم صيغة الوقت HH:mm.";
      }
      if (
        TIME_PATTERN.test(exception.startTime) &&
        TIME_PATTERN.test(exception.endTime) &&
        exception.startTime >= exception.endTime
      ) {
        errors[`${key}.endTime`] = "وقت النهاية يجب أن يأتي بعد البداية.";
      }
    }

    if (exception.note.trim().length > 200) {
      errors[`${key}.note`] = "الملاحظة طويلة جدًا (الحد 200 حرف).";
    }
  }

  return { ok: Object.keys(errors).length === 0, errors };
}

export function toSchedulePayload(
  week: RuleDraft[],
  exceptions: ExceptionDraft[],
): SchedulePayload {
  const enabled = week.filter((rule) => rule.enabled);
  const payload: SchedulePayload = {
    rules: enabled.map((rule) => ({
      weekday: rule.weekday,
      startTime: rule.startTime,
      endTime: rule.endTime,
      slotMinutes: rule.slotMinutes,
      bufferMinutes: rule.bufferMinutes,
    })),
    exceptions: [],
    ruleOrder: enabled.map((rule) => rule.weekday),
    exceptionOrder: [],
  };

  for (const exception of exceptions) {
    const note = exception.note.trim();
    payload.exceptions.push({
      date: exception.date,
      isClosed: exception.isClosed,
      ...(exception.isClosed
        ? {}
        : { startTime: exception.startTime, endTime: exception.endTime }),
      ...(note ? { note } : {}),
    });
    payload.exceptionOrder.push(exception.id);
  }

  return payload;
}

function sameRule(a: RuleLike, b: RuleDraft): boolean {
  return (
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    Number(a.slotMinutes) === Number(b.slotMinutes) &&
    Number(a.bufferMinutes) === Number(b.bufferMinutes)
  );
}

/**
 * Summarises what a save would replace. The service replaces the whole weekly
 * rule set (`lib/repositories/supabase/availability.repository.ts:70-84`), so
 * the editor shows this diff and requires an explicit confirmation.
 */
export function diffSchedule(
  currentRules: RuleLike[],
  currentExceptions: ExceptionLike[],
  week: RuleDraft[],
  exceptions: ExceptionDraft[],
): ScheduleDiff {
  const currentByWeekday = new Map<number, RuleLike>();
  for (const rule of currentRules) {
    if (!currentByWeekday.has(rule.weekday)) {
      currentByWeekday.set(rule.weekday, rule);
    }
  }

  const added: number[] = [];
  const removed: number[] = [];
  const changed: number[] = [];
  const unchanged: number[] = [];

  for (const rule of week) {
    const current = currentByWeekday.get(rule.weekday);
    if (!rule.enabled) {
      if (current) removed.push(rule.weekday);
      continue;
    }
    if (!current) {
      added.push(rule.weekday);
      continue;
    }
    if (sameRule(current, rule)) {
      unchanged.push(rule.weekday);
    } else {
      changed.push(rule.weekday);
    }
  }

  // Weekdays present in the stored schedule but outside 0-6 are impossible, and
  // every weekday 0-6 is covered above, so `removed` is complete.

  const currentKey = new Map<string, string>();
  for (const exception of currentExceptions) {
    currentKey.set(exception.date, exceptionSignature(exception));
  }
  const nextKey = new Map<string, string>();
  for (const exception of exceptions) {
    const note = exception.note.trim();
    nextKey.set(
      exception.date,
      exceptionSignature({
        date: exception.date,
        isClosed: exception.isClosed,
        startTime: exception.isClosed ? undefined : exception.startTime,
        endTime: exception.isClosed ? undefined : exception.endTime,
        note: note || undefined,
      }),
    );
  }

  let exceptionsAdded = 0;
  let exceptionsRemoved = 0;
  let exceptionsChanged = false;
  for (const [date, signature] of nextKey) {
    const previous = currentKey.get(date);
    if (previous === undefined) exceptionsAdded += 1;
    else if (previous !== signature) exceptionsChanged = true;
  }
  for (const date of currentKey.keys()) {
    if (!nextKey.has(date)) exceptionsRemoved += 1;
  }

  return {
    added,
    removed,
    changed,
    unchanged,
    exceptionsAdded,
    exceptionsRemoved,
    exceptionsChanged,
    hasChanges:
      added.length > 0 ||
      removed.length > 0 ||
      changed.length > 0 ||
      exceptionsAdded > 0 ||
      exceptionsRemoved > 0 ||
      exceptionsChanged,
  };
}

function exceptionSignature(exception: ExceptionLike): string {
  const closed = exception.isClosed ?? false;
  return [
    closed ? "closed" : "open",
    closed ? "" : (exception.startTime ?? ""),
    closed ? "" : (exception.endTime ?? ""),
    (exception.note ?? "").trim(),
  ].join("|");
}

/**
 * The server reports field errors against the array it received
 * (`rules.0.startTime`). Rewrites them onto the draft rows the user sees.
 */
export function mapServerFieldErrors(
  fieldErrors: Record<string, string> | undefined,
  order: { ruleOrder: number[]; exceptionOrder: string[] },
): Record<string, string> {
  const mapped: Record<string, string> = {};
  if (!fieldErrors) return mapped;

  for (const [key, message] of Object.entries(fieldErrors)) {
    const rule = /^rules\.(\d+)(?:\.(.+))?$/.exec(key);
    if (rule) {
      const weekday = order.ruleOrder[Number(rule[1])];
      if (weekday === undefined) {
        mapped.form = message;
      } else {
        mapped[`rules.${weekday}.${rule[2] ?? "form"}`] = message;
      }
      continue;
    }
    const exception = /^exceptions\.(\d+)(?:\.(.+))?$/.exec(key);
    if (exception) {
      const id = order.exceptionOrder[Number(exception[1])];
      if (id === undefined) {
        mapped.form = message;
      } else {
        mapped[`exceptions.${id}.${exception[2] ?? "form"}`] = message;
      }
      continue;
    }
    mapped.form = message;
  }

  return mapped;
}

/** Mirrors `weekdayName` in `lib/time.ts:76-82` without the date-fns bundle. */
export function weekdayName(locale: string, weekday: number): string {
  const intl =
    locale === "tr" ? "tr-TR" : locale === "en" ? "en-US" : "ar-u-nu-latn";
  const base = Date.UTC(2024, 0, 7); // Sunday
  return new Intl.DateTimeFormat(intl, {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(base + weekday * 86_400_000));
}
