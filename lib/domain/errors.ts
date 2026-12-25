/**
 * Typed, safe application errors.
 *
 * Expected failures are thrown as `AppError` and mapped to an `ActionResult`
 * at the controller (server action) boundary. Anything else is treated as a
 * bug and mapped to `INTERNAL_ERROR` without leaking details.
 */

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "SLOT_TAKEN"
  | "INVALID_SLOT"
  | "PAST_SLOT"
  | "SERVICE_NOT_OFFERED"
  | "DOCTOR_INACTIVE"
  | "SERVICE_INACTIVE"
  | "CUTOFF_PASSED"
  | "IDEMPOTENCY_KEY_REUSED"
  | "INVALID_TRANSITION"
  | "STALE_VERSION"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "TOKEN_INVALID"
  | "ACCOUNT_DISABLED"
  | "DEACTIVATION_BLOCKED"
  | "SCHEDULE_CONFLICTS"
  | "DEMO_ONLY"
  | "UNAVAILABLE"
  | "INTERNAL_ERROR";

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "المدخلات غير صحيحة. يرجى مراجعة الحقول والمحاولة مرة أخرى.",
  UNAUTHENTICATED: "يجب تسجيل الدخول للمتابعة.",
  FORBIDDEN: "لا تملك صلاحية للقيام بهذا الإجراء.",
  NOT_FOUND: "لم يتم العثور على السجل المطلوب.",
  SLOT_TAKEN: "هذا الوقت لم يعد متاحًا. يرجى اختيار وقت آخر.",
  INVALID_SLOT: "الوقت المحدد لا يطابق الأوقات المتاحة للطبيب.",
  PAST_SLOT: "لا يمكن الحجز في وقت مضى.",
  SERVICE_NOT_OFFERED: "الطبيب المحدد لا يقدم هذه الخدمة.",
  DOCTOR_INACTIVE: "الطبيب غير متاح للحجز حاليًا.",
  SERVICE_INACTIVE: "الخدمة غير متاحة حاليًا.",
  CUTOFF_PASSED: "لا يمكن تنفيذ هذا الإجراء لأنه أقل من 24 ساعة قبل موعدك.",
  IDEMPOTENCY_KEY_REUSED: "تم استخدام مفتاح الطلب مسبقًا ببيانات مختلفة.",
  INVALID_TRANSITION: "لا يمكن الانتقال إلى هذه الحالة من الحالة الحالية للموعد.",
  STALE_VERSION: "تم تعديل الموعد من طرف آخر. يرجى إعادة المحاولة.",
  EMAIL_TAKEN: "هذا البريد الإلكتروني مسجل مسبقًا.",
  INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  RATE_LIMITED: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
  TOKEN_INVALID: "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.",
  ACCOUNT_DISABLED: "هذا الحساب معطّل. تواصل مع الإدارة.",
  DEACTIVATION_BLOCKED:
    "لا يمكن تعطيل الطبيب لوجود مواعيد مستقبلية مرتبطة به. ألغِ المواعيد أو أعد جدولتها أولًا.",
  SCHEDULE_CONFLICTS:
    "أوقات العمل الجديدة تتعارض مع مواعيد قائمة. لم يتم استبدال القواعد الحالية.",
  DEMO_ONLY: "مبدّل الأدوار التجريبي متاح في بيئة التطوير فقط.",
  UNAVAILABLE: "الخدمة غير متاحة مؤقتًا. يرجى المحاولة لاحقًا.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. يرجى المحاولة لاحقًا.",
};

const DEFAULT_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SLOT_TAKEN: 409,
  INVALID_SLOT: 400,
  PAST_SLOT: 400,
  SERVICE_NOT_OFFERED: 400,
  DOCTOR_INACTIVE: 409,
  SERVICE_INACTIVE: 409,
  CUTOFF_PASSED: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  INVALID_TRANSITION: 409,
  STALE_VERSION: 409,
  EMAIL_TAKEN: 409,
  INVALID_CREDENTIALS: 401,
  RATE_LIMITED: 429,
  TOKEN_INVALID: 400,
  ACCOUNT_DISABLED: 403,
  DEACTIVATION_BLOCKED: 409,
  SCHEDULE_CONFLICTS: 409,
  DEMO_ONLY: 403,
  UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export interface AppErrorOptions {
  status?: number;
  fieldErrors?: Record<string, string>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(code: ErrorCode, message?: string, options: AppErrorOptions = {}) {
    super(message ?? DEFAULT_MESSAGES[code], { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.status = options.status ?? DEFAULT_STATUS[code];
    this.fieldErrors = options.fieldErrors;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function forbidden(): AppError {
  return new AppError("FORBIDDEN");
}

export function notFound(message?: string): AppError {
  return new AppError("NOT_FOUND", message);
}

export function validationError(
  fieldErrors: Record<string, string>,
  message?: string,
): AppError {
  return new AppError("VALIDATION_ERROR", message, { fieldErrors });
}
