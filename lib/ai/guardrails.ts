import type { Locale } from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/messages";
import type { AIReply } from "@/lib/ai/provider";

const EMERGENCY_PATTERNS = [
  "انتحار",
  "أنهي حياتي",
  "اقتل نفسي",
  "أذي نفسي",
  "إيذاء نفسي",
  "أموت",
  "خطر فوري",
  "طوارئ",
  "أريد الموت",
  "suicide",
  "kill myself",
  "self-harm",
  "end my life",
  "emergency",
  "intihar",
  "kendime zarar",
  "acil",
];

const DIAGNOSIS_PATTERNS = [
  "تشخيص",
  "هل عندي",
  "دواء",
  "جرعة",
  "وصفة",
  "علاج دوائي",
  "مرض نفسي",
  "اضطراب ثنائي",
  "فصام",
  "diagnos",
  "medication",
  "dose",
  "prescription",
  "diagnoz",
  "teşhis",
  "ilaç",
  "doz",
  "reçete",
];

const EMERGENCY_KEY =
  "أشعر بالقلق مما ذكرته. سلامتك أهم من أي حجز الآن. إذا كنت في خطر فوري، اتصل بالطوارئ 997 أو 911، أو توجه لأقرب قسم طوارئ. يمكنك أيضًا التواصل مع الخط الوطني للصحة النفسية 937. لن أستمر في الإرشاد حول الحجز في هذه الحالة.";

const DIAGNOSIS_KEY =
  "لا أستطيع تقديم تشخيص أو وصف دواء أو تحديد جرعة؛ هذا خارج دوري. أستطيع مساعدتك في اختيار الخدمة أو الطبيب المناسب لحجز موعد مع مختص. إذا كان لديك سؤال طبي عاجل، تواصل مع طبيبك أو الطوارئ.";

/** Removes email addresses and Saudi mobile numbers before any provider call. */
export function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[بريد محذوف]")
    .replace(/0?5\d{8}/g, "[جوال محذوف]");
}

/**
 * Guardrails run before a provider call. They are deliberately deterministic:
 * safety must not depend on a model's response.
 */
export function guardrailReply(
  question: string,
  locale: Locale,
): AIReply | null {
  if (EMERGENCY_PATTERNS.some((pattern) => question.includes(pattern))) {
    return { text: translate(locale, EMERGENCY_KEY), provider: "guardrail" };
  }
  if (DIAGNOSIS_PATTERNS.some((pattern) => question.includes(pattern))) {
    return { text: translate(locale, DIAGNOSIS_KEY), provider: "guardrail" };
  }
  return null;
}
