import { z } from "zod";

import {
  MAX_HISTORY_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
} from "@/lib/ai/policy";
import { validationError } from "@/lib/domain/errors";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Parses with a Zod schema and throws a field-mapped `AppError`. */
export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key =
        issue.path.length > 0 ? issue.path.map(String).join(".") : "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw validationError(fieldErrors, "يرجى تصحيح الحقول المميزة.");
  }
  return result.data;
}

const emailField = z
  .string()
  .trim()
  .min(1, "أدخل البريد الإلكتروني.")
  .regex(EMAIL_PATTERN, "صيغة البريد الإلكتروني غير صحيحة.");

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "الاسم يجب أن يكون حرفين على الأقل.")
    .max(80, "الاسم طويل جدًا."),
  email: emailField,
  password: z
    .string()
    .min(6, "كلمة المرور يجب ألا تقل عن 6 أحرف.")
    .max(128, "كلمة المرور طويلة جدًا."),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "أدخل كلمة المرور."),
});

export const requestPasswordResetSchema = z.object({
  email: emailField,
});

export const confirmPasswordResetSchema = z
  .object({
    token: z.string().trim().optional(),
    password: z
      .string()
      .min(6, "كلمة المرور يجب ألا تقل عن 6 أحرف.")
      .max(128, "كلمة المرور طويلة جدًا."),
    confirmPassword: z.string().min(1, "أعد كتابة كلمة المرور."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "كلمتا المرور غير متطابقتين.",
    path: ["confirmPassword"],
  });

export const updateDoctorProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "الاسم يجب أن يكون حرفين على الأقل.")
    .max(80, "الاسم طويل جدًا."),
  title: z
    .string()
    .trim()
    .min(1, "أدخل المسمى الوظيفي.")
    .max(120, "المسمى الوظيفي طويل جدًا."),
  phone: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .regex(/^0?5\d{8}$/, "أدخل رقم جوال سعودي صالح (05xxxxxxxx)."),
    ])
    .optional(),
  bio: z.string().trim().max(600, "النبذة يجب ألا تتجاوز 600 حرف."),
  languages: z
    .array(z.string().trim().min(1).max(40, "اسم اللغة طويل جدًا."))
    .min(1, "اختر لغة واحدة على الأقل.")
    .max(10, "اختر 10 لغات كحد أقصى."),
  sessionTypes: z
    .array(z.enum(["in_person", "online"]))
    .min(1, "اختر نوع جلسة واحدًا على الأقل."),
});

export type UpdateDoctorProfileInput = z.infer<
  typeof updateDoctorProfileSchema
>;

export const inviteStaffSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "الاسم يجب أن يكون حرفين على الأقل.")
    .max(80, "الاسم طويل جدًا."),
  email: emailField,
  role: z.enum(["doctor", "admin"], {
    error: "الدور يجب أن يكون طبيبًا أو مديرًا.",
  }),
});

export const disableUserSchema = z.object({
  userId: z.string().trim().min(1, "معرّف المستخدم مطلوب."),
  disabled: z.boolean().optional(),
});

export const roleSchema = z.enum(["patient", "doctor", "admin"]);

export const createAppointmentSchema = z.object({
  doctorId: z.string().trim().min(1, "اختر الطبيب."),
  serviceId: z.string().trim().min(1, "اختر الخدمة."),
  startAt: z.string().trim().min(1, "اختر وقت الموعد."),
  sessionType: z.enum(["in_person", "online"]).optional(),
  genderPreference: z.enum(["any", "female", "male"]).optional(),
  reason: z.string().trim().max(500, "سبب الزيارة يجب ألا يتجاوز 500 حرف.").optional(),
  patientName: z.string().trim().max(80, "الاسم طويل جدًا.").optional(),
  patientEmail: z
    .union([z.literal(""), z.string().trim().regex(EMAIL_PATTERN, "صيغة البريد الإلكتروني غير صحيحة.")])
    .optional(),
  patientPhone: z
    .string()
    .trim()
    .min(7, "أدخل رقم جوال صحيح.")
    .max(20, "رقم الجوال طويل جدًا."),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "مفتاح الطلب غير صالح.")
    .max(120, "مفتاح الطلب طويل جدًا.")
    .optional(),
});

export const availabilityQuerySchema = z.object({
  doctorId: z.string().trim().min(1, "اختر الطبيب."),
  serviceId: z.string().trim().min(1, "اختر الخدمة."),
  fromDate: z
    .string()
    .trim()
    .regex(DATE_PATTERN, "استخدم صيغة التاريخ YYYY-MM-DD.")
    .optional(),
  days: z.coerce.number().int().min(1).max(60).optional(),
});

export const appointmentIdInputSchema = z.union([
  z.string().trim().min(1),
  z.object({ appointmentId: z.string().trim().min(1) }),
]);

export const cancelAppointmentSchema = z.union([
  z.string().trim().min(1),
  z.object({
    appointmentId: z.string().trim().min(1),
    reason: z.string().trim().max(300, "السبب طويل جدًا.").optional(),
  }),
]);

export const rejectAppointmentSchema = z.object({
  appointmentId: z.string().trim().min(1),
  reason: z.string().trim().max(300, "السبب طويل جدًا.").optional(),
});

export const bulkReviewAppointmentsSchema = z.object({
  appointmentIds: z
    .array(z.string().trim().min(1, "معرّف الموعد مطلوب."))
    .min(1, "اختر موعدًا واحدًا على الأقل.")
    .max(50, "يمكن مراجعة 50 موعدًا كحد أقصى.")
    .transform((ids) => [...new Set(ids)]),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(300, "السبب طويل جدًا.").optional(),
});

export type BulkReviewAppointmentsInput = z.infer<
  typeof bulkReviewAppointmentsSchema
>;

export const rescheduleAppointmentSchema = z.object({
  appointmentId: z.string().trim().min(1),
  startAt: z.string().trim().min(1, "اختر الوقت الجديد."),
});

const ruleSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  startTime: z.string().regex(TIME_PATTERN, "استخدم صيغة الوقت HH:mm."),
  endTime: z.string().regex(TIME_PATTERN, "استخدم صيغة الوقت HH:mm."),
  slotMinutes: z.number().int().min(5).max(240).optional(),
  bufferMinutes: z.number().int().min(0).max(120).optional(),
});

const exceptionSchema = z.object({
  date: z.string().regex(DATE_PATTERN, "استخدم صيغة التاريخ YYYY-MM-DD."),
  isClosed: z.boolean(),
  startTime: z.string().regex(TIME_PATTERN, "استخدم صيغة الوقت HH:mm.").optional(),
  endTime: z.string().regex(TIME_PATTERN, "استخدم صيغة الوقت HH:mm.").optional(),
  note: z.string().trim().max(200).optional(),
});

export const updateAvailabilitySchema = z.object({
  doctorId: z.string().trim().min(1).optional(),
  rules: z.array(ruleSchema).max(7, "أرسل حتى 7 قواعد أسبوعية."),
  exceptions: z.array(exceptionSchema).max(60).optional(),
});

export const toggleDoctorSchema = z.union([
  z.string().trim().min(1),
  z.object({
    doctorId: z.string().trim().min(1),
    isActive: z.boolean().optional(),
  }),
]);

export const toggleServiceSchema = z.union([
  z.string().trim().min(1),
  z.object({
    serviceId: z.string().trim().min(1),
    isActive: z.boolean().optional(),
  }),
]);

export const askAssistantSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "يرجى كتابة سؤالك أولًا.")
    .max(MAX_MESSAGE_CHARS, "السؤال طويل جدًا (الحد 600 حرف)."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(MAX_HISTORY_MESSAGE_CHARS),
      }),
    )
    .max(MAX_HISTORY_MESSAGES)
    .optional(),
});

export type AskAssistantInput = z.infer<typeof askAssistantSchema>;
