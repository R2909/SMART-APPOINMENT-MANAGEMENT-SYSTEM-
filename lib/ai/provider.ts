import type { Locale } from "@/lib/i18n/config";

export interface AIInput {
  question: string;
  context: string;
  language: string;
  locale: Locale;
}

export interface AIReply {
  text: string;
  provider: string;
}

/**
 * Target interface of the Adapter pattern.
 *
 * The domain depends on this small contract. OpenAI, Gemini, and the mock
 * provider are adapted behind it; none of their response shapes leak into the
 * assistant service.
 */
export interface AIProvider {
  readonly id: string;
  chat(input: AIInput): Promise<AIReply>;
}
