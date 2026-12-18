import "server-only";

import { buildContext } from "@/lib/ai/context";
import { guardrailReply, redact } from "@/lib/ai/guardrails";
import {
  evaluateConversationLimits,
  MAX_HISTORY_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
  type ChatMessage,
} from "@/lib/ai/policy";
import type { AIProvider, AIReply } from "@/lib/ai/provider";
import { buildProviders } from "@/lib/ai/providers";
import { verifyReply } from "@/lib/ai/verify";
import type { Locale } from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/messages";
import type { CatalogRepository } from "@/lib/repositories/ports";

const EMPTY_QUESTION_KEY =
  "اكتب سؤالك حول الخدمة أو الطبيب أو خطوات الحجز.";
const LIMIT_REACHED_KEY =
  "بلغت الحد الأقصى لعدد الأسئلة في هذه المحادثة (6 أسئلة). يمكنك الحجز مباشرة من صفحة الحجز /book أو متابعة مواعيدك من صفحة مواعيدي /appointments.";
const UNAVAILABLE_KEY =
  "المساعد غير متاح مؤقتًا. يمكنك الحجز مباشرة من صفحة الحجز /book أو متابعة مواعيدك من صفحة مواعيدي /appointments.";

export interface AskAssistantOptions {
  history?: ChatMessage[];
  provider?: AIProvider | null;
  /** Server-side prior question count (session cookie), max with history. */
  priorQuestionCount?: number;
}

function languageName(locale: Locale): string {
  if (locale === "ar") return "Arabic";
  if (locale === "tr") return "Turkish";
  return "English";
}

/**
 * Clamps history count and message length, and redacts PII from every turn
 * (user and assistant) before it can reach limits, prompts, or providers.
 */
function sanitizeHistory(history: ChatMessage[] | undefined): ChatMessage[] {
  return (history ?? [])
    .slice(-MAX_HISTORY_MESSAGES)
    .map((message) => ({
      role: message.role,
      // Redact the full message first so PII at the length boundary is not
      // cut into an unrecognised fragment, then enforce the hard cap.
      content: redact(message.content).slice(0, MAX_HISTORY_MESSAGE_CHARS),
    }));
}

/**
 * Domain-facing assistant service.
 *
 * Order: normalize/redact → guardrails → conversation limits → context →
 * provider → output verification. Guardrails precede limits so an emergency
 * is always answered with safety guidance, never a limit reply. No provider
 * call happens for empty input, limit replies, or guardrail replies.
 */
export async function askAssistant(
  question: string,
  locale: Locale,
  catalog: CatalogRepository,
  options: AskAssistantOptions = {},
): Promise<AIReply> {
  // Slice before redaction so a placeholder is never cut mid-string.
  const cleaned = redact(question.trim().slice(0, MAX_MESSAGE_CHARS));
  if (!cleaned) {
    return {
      text: translate(locale, EMPTY_QUESTION_KEY),
      provider: "guardrail",
    };
  }

  const blocked = guardrailReply(cleaned, locale);
  if (blocked) return blocked;

  const history = sanitizeHistory(options.history);
  const limits = evaluateConversationLimits({
    message: cleaned,
    history,
    priorQuestionCount: options.priorQuestionCount,
  });
  if (limits.limited) {
    return {
      text: translate(locale, LIMIT_REACHED_KEY),
      provider: "limit",
      handoff: "both",
    };
  }

  const fallbackReply: AIReply = {
    text: translate(locale, UNAVAILABLE_KEY),
    provider: "unavailable",
    handoff: "both",
  };

  const provider =
    options.provider === undefined ? buildProviders() : options.provider;
  if (!provider) return fallbackReply;

  const context = await buildContext(locale, catalog);
  try {
    const raw = await provider.chat({
      question: cleaned,
      context,
      language: languageName(locale),
      locale,
      history,
    });
    const verified = verifyReply(raw.text, raw.provider, fallbackReply);
    return limits.handoff ? { ...verified, handoff: "both" } : verified;
  } catch (error) {
    console.error(`${provider.id} provider failed`, error);
    return fallbackReply;
  }
}
