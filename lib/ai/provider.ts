import type { ChatMessage } from "@/lib/ai/policy";
import type { Locale } from "@/lib/i18n/config";

export type AIHandoff = "book" | "appointments" | "both";

export interface AIInput {
  question: string;
  context: string;
  language: string;
  locale: Locale;
  history?: ChatMessage[];
}

export interface AIReply {
  text: string;
  provider: string;
  handoff?: AIHandoff;
}

/**
 * Target interface of the Adapter pattern.
 *
 * The domain depends on this small contract. External providers (Gemini today)
 * are adapted behind it; their request/response shapes never leak into the
 * assistant service.
 */
export interface AIProvider {
  readonly id: string;
  chat(input: AIInput): Promise<AIReply>;
}
