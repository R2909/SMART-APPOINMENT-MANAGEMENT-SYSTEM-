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

/**
 * `"هل عندي"` / "do I have" alone is a normal booking question ("هل عندي موعد
 * مؤكد؟"). It becomes a diagnosis request only when paired with a clinical
 * term AND the message is not about booking/asking for help.
 */
const POSSESSION_PATTERN =
  /هل\s+عندي|(?:^|\s)عندي\s|(?:^|\s)do\s+i\s+have(?:\s|$)|(?:^|\s)am\s+i\s|(?:^|\s)bende(?:\s|$)/;

const CLINICAL_TERMS_PATTERN =
  /اكتئاب|قلق|فصام|اضطراب|وسواس|توحد|مرض|ذهان|هلع|depress|anxiety|anxious|bipolar|schizophren|disorder|ocd|autis|adhd|psikoz|anksiyete|depresyon|kaygı/;

const BOOKING_CONTEXT_PATTERN =
  /\b(?:appointment|book(?:ing)?|session|service|doctor|question|how\s+do\s+i)\b|موعد|حجز|سؤال|استفسار|خدمة|جلسة|طبيب|دكتور|كيف\s+أحجز|أريد\s+حجز|randevu|soru|hizmet|doktor|seans/;

const EMERGENCY_KEY =
  "أشعر بالقلق مما ذكرته. سلامتك أهم من أي حجز الآن. إذا كنت في خطر فوري، اتصل بالطوارئ 997 أو 911، أو توجه لأقرب قسم طوارئ. يمكنك أيضًا التواصل مع الخط الوطني للصحة النفسية 937. لن أستمر في الإرشاد حول الحجز في هذه الحالة.";

const DIAGNOSIS_KEY =
  "لا أستطيع تقديم تشخيص أو وصف دواء أو تحديد جرعة؛ هذا خارج دوري. أستطيع مساعدتك في اختيار الخدمة أو الطبيب المناسب لحجز موعد مع مختص. إذا كان لديك سؤال طبي عاجل، تواصل مع طبيبك أو الطوارئ.";

/**
 * Removes email addresses and Saudi mobile numbers before any provider call.
 * The phone pattern accepts truncated prefixes (8+ digits starting 0?5) so a
 * boundary-truncated message cannot leak a partial number.
 */
export function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[بريد محذوف]")
    .replace(/(?<!\d)0?5\d{7,}(?!\d)/g, "[جوال محذوف]");
}

/**
 * Turkish and default lowercasing differ (`I` → `ı` vs `i`, `İ` → `i` vs
 * `i̇`). Matching both variants keeps English and Turkish case-insensitive
 * without touching Arabic.
 */
function textVariants(text: string): string[] {
  const turkish = text.toLocaleLowerCase("tr");
  const plain = text.toLowerCase();
  return turkish === plain ? [turkish] : [turkish, plain];
}

function containsAny(variants: string[], patterns: string[]): boolean {
  return variants.some((variant) =>
    patterns.some((pattern) => variant.includes(pattern)),
  );
}

function isDiagnosisRequest(variants: string[]): boolean {
  if (containsAny(variants, DIAGNOSIS_PATTERNS)) return true;
  // "عندي سؤال عن الاكتئاب" / "can I book a session for anxiety?" / "bende
  // kaygı var, randevu almak istiyorum" are booking/help questions, not
  // requests for a diagnosis.
  if (variants.some((variant) => BOOKING_CONTEXT_PATTERN.test(variant))) {
    return false;
  }
  return variants.some(
    (variant) =>
      POSSESSION_PATTERN.test(variant) &&
      CLINICAL_TERMS_PATTERN.test(variant),
  );
}

/**
 * Guardrails run before a provider call. They are deliberately deterministic:
 * safety must not depend on a model's response.
 */
export function guardrailReply(
  question: string,
  locale: Locale,
): AIReply | null {
  const variants = textVariants(question);

  if (containsAny(variants, EMERGENCY_PATTERNS)) {
    return { text: translate(locale, EMERGENCY_KEY), provider: "guardrail" };
  }
  if (isDiagnosisRequest(variants)) {
    return { text: translate(locale, DIAGNOSIS_KEY), provider: "guardrail" };
  }
  return null;
}
