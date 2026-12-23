export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        fieldErrors?: Record<string, string>;
        /** Present on RATE_LIMITED so the UI can show a countdown/Retry-After. */
        retryAfterSeconds?: number;
      };
    };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
  extra?: { retryAfterSeconds?: number },
): ActionResult<T> {
  return {
    ok: false,
    error: {
      code,
      message,
      fieldErrors,
      ...(extra?.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: extra.retryAfterSeconds }
        : {}),
    },
  };
}

export const ERROR_MESSAGES: Record<string, string> = {
  INVALID_INPUT: "بعض الحقول غير صحيحة. يرجى مراجعة البيانات.",
  UNAUTHENTICATED: "يجب تسجيل الدخول للمتابعة.",
  FORBIDDEN: "لا تملك صلاحية تنفيذ هذا الإجراء.",
  NOT_FOUND: "لم يتم العثور على السجل المطلوب.",
  SLOT_TAKEN: "هذا الموعد لم يعد متاحًا. اختر وقتًا آخر.",
  OUTSIDE_AVAILABILITY: "الوقت المختار خارج أوقات العمل المتاحة.",
  INVALID_TRANSITION: "لا يمكن تنفيذ هذا الإجراء على حالة الموعد الحالية.",
  CUTOFF_PASSED: "لا يمكن الإلغاء أو التعديل بعد 24 ساعة من الموعد.",
  SERVICE_NOT_OFFERED: "هذه الخدمة غير متاحة لهذا الطبيب.",
  DUPLICATE_EMAIL: "هذا البريد مسجّل مسبقًا.",
  INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  RATE_LIMITED: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
  TOKEN_INVALID: "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.",
  ACCOUNT_DISABLED: "هذا الحساب معطّل. تواصل مع الإدارة.",
  INTERNAL: "حدث خطأ غير متوقع. حاول مرة أخرى.",
};
