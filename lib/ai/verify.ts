import type { AIReply } from "@/lib/ai/provider";

/**
 * Deterministic post-provider output verification.
 *
 * A model must never claim an appointment was booked, confirmed, cancelled,
 * or rescheduled, and must never state a diagnosis, prescribe medication, or
 * give a dose — the assistant only guides. Anything invalid is replaced with
 * the caller-provided safe fallback.
 */
export const MAX_REPLY_CHARS = 1800;

const BOOKING_CLAIM_PATTERNS: readonly RegExp[] = [
  /تم\s+الحجز/,
  /تم\s+تأكيد\s+(?:موعدك|الموعد|الحجز)/,
  /تم\s+إلغاء\s+(?:موعدك|الموعد|الحجز)/,
  /تم\s+حجز\s+(?:موعدك|الموعد)/,
  /تم\s+إعادة\s+جدولة\s+(?:موعدك|الموعد)/,
  /booked\s+successfully/i,
  /confirmed\s+your\s+appointment/i,
  /cancel(?:l)?ed\s+your\s+appointment/i,
  /appointment\s+(?:has\s+been|was)\s+(?:booked|confirmed|cancelled|canceled)/i,
  /randevunuz\s+(?:onaylandı|iptal\s+edildi|alındı)/i,
];

/**
 * Affirmative diagnosis / prescription / dose claims. Kept specific so safe
 * refusals ("لا أستطيع تقديم تشخيص", "لا أصف دواء", "Teşhis koyamaz") pass.
 */
const CLINICAL_CLAIM_PATTERNS: readonly RegExp[] = [
  // Arabic: diagnosis and medication claims
  /(?:لديك|عندك)\s+(?:اكتئاب|قلق|فصام|اضطراب|وسواس|توحد|ذهان|مرض)/,
  /[أا]نت\s+مصاب(?:\s*ب|\s|$)/,
  /تشخيصك\s+(?:هو|هي|[:：])/,
  /(?:^|\s)(?:خذ|تناول|استخدم)\s+(?:دواء|أدوية|حبوب)/,
  /الدواء\s+المناسب/,
  // English: diagnosis and medication claims
  /you\s+have\s+(?:depression|anxiety|bipolar|schizophrenia|ocd|adhd|autism|ptsd|a\s+disorder|mental\s+illness)/i,
  /you\s+are\s+(?:diagnosed|suffering)\s+with/i,
  /(?:i\s+diagnose|diagnosis\s+is)\b/i,
  /you\s+should\s+take\b/i,
  /(?:take|prescribe|start)\s+(?:medication|medicine|pills?|drugs?)\b/i,
  // Turkish: diagnosis and medication claims
  /teşhis(?!\s*(?:koyamaz|koyamam|koymam|edemez|edemem))/,
  /ilaç\s+kullan|ilaç\s+(?:almalısın|almalısınız|öneriyorum)/,
  /(?:sende|sizde)\s+(?:depresyon|kaygı|anksiyete|şizofreni|okb|otizm|bipolar)/,
  /(?:depresyon|kaygı\s+bozukluğu|şizofreni|bipolar\s+bozukluk)\s+(?:var|olduğunu|olabilir)/,
  // Dose units in any language (e.g. 20mg, 500 mg, 2 ml)
  /\b\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|ug|g|ml|iu)\b/i,
];

/**
 * Refusal clauses are allowed to mention diagnosis/medication vocabulary
 * ("لا أستطيع تقديم تشخيص", "I cannot diagnose", "Teşhis koyamaz") — but only
 * the refusal segment itself. Contrast connectors split sentences so a mixed
 * "refusal + affirmative claim" is still checked on the claim segment.
 */
const REFUSAL_SEGMENT_PATTERN =
  /لا\s+(?:أستطيع|استطيع|يمكنني|أصف|اقدم|أقدم|أحدد)|(?:\bi\s+)?(?:am\s+not\s+able\s+to|am\s+unable\s+to|cannot|can't|can\s+not|do\s+not|don't|won't|will\s+not)\b|(?:teşhis|teşhisi)\s+(?:koyamaz|koyamam|koymam|edemez|edemem)|ilaç\s+(?:reçete\s+edemez|öneremem|veremem)|reçete\s+edemez/i;

/**
 * Continuation fragments of a refusal list ("..., prescribe medication, or
 * set a dose", "أو وصف دواء"). They inherit the preceding refusal context.
 */
const REFUSAL_FRAGMENT_PATTERN =
  /^(?:(?:or|and|و|أو|ve)\s+)?(?:prescribe|provide|give|set|determine|recommend|suggest|diagnose|state|offer|وصف|تقديم|إعطاء|تحديد|اقتراح|تشخيص|reçete|belirle|önerme)/i;

const SENTENCE_SPLIT_PATTERN =
  /[.!?؟؛;\n]+|\b(?:but|however|and|ama|fakat|ve)\b|(?:لكن|ولكن)/;
const COMMA_SPLIT_PATTERN = /[،,]/;

/**
 * Turkish and default lowercasing differ (`I` → `ı` vs `i`, `İ` → `i` vs
 * `i̇`), so evaluate both variants. This keeps English and Turkish matching
 * case-insensitive (`BOOKED SUCCESSFULLY`, `İLAÇ`) without touching Arabic.
 */
function textVariants(text: string): string[] {
  const turkish = text.toLocaleLowerCase("tr");
  const plain = text.toLowerCase();
  return turkish === plain ? [turkish] : [turkish, plain];
}

function sentenceHasUnsafeClaim(sentence: string): boolean {
  const segments = sentence
    .split(COMMA_SPLIT_PATTERN)
    .map((segment) => segment.trim())
    .filter(Boolean);

  let afterRefusal = false;
  for (const segment of segments) {
    if (BOOKING_CLAIM_PATTERNS.some((pattern) => pattern.test(segment))) {
      return true;
    }
    if (REFUSAL_SEGMENT_PATTERN.test(segment)) {
      afterRefusal = true;
      continue;
    }
    if (afterRefusal && REFUSAL_FRAGMENT_PATTERN.test(segment)) {
      continue;
    }
    if (CLINICAL_CLAIM_PATTERNS.some((pattern) => pattern.test(segment))) {
      return true;
    }
    afterRefusal = false;
  }
  return false;
}

export function containsUnsafeClaim(text: string): boolean {
  return textVariants(text).some((variant) =>
    variant
      .split(SENTENCE_SPLIT_PATTERN)
      .some((sentence) => sentenceHasUnsafeClaim(sentence)),
  );
}

export function verifyReply(
  rawText: string,
  providerId: string,
  fallback: AIReply,
): AIReply {
  const text = rawText.trim();
  if (
    text.length === 0 ||
    text.length > MAX_REPLY_CHARS ||
    containsUnsafeClaim(text)
  ) {
    return fallback;
  }
  return { text, provider: providerId };
}
