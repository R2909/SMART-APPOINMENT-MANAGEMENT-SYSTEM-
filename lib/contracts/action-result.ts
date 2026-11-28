export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        fieldErrors?: Record<string, string>;
      };
    };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
): ActionResult<T> {
  return { ok: false, error: { code, message, fieldErrors } };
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
  INTERNAL: "حدث خطأ غير متوقع. حاول مرة أخرى.",
};
