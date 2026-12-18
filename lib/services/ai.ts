import "server-only";

import { askAssistant as askAssistantService } from "@/lib/ai/service";
import type { AskAssistantOptions } from "@/lib/ai/service";
import type { AIReply } from "@/lib/ai/provider";
import { getRepositories } from "@/lib/container";
import type { Locale } from "@/lib/i18n/config";

export type { AIReply } from "@/lib/ai/provider";
export type { AskAssistantOptions } from "@/lib/ai/service";
export type { ChatMessage } from "@/lib/ai/policy";

/**
 * Thin service facade over the AI Adapter composition.
 *
 * The domain-facing signature stays small; the provider chain, guardrails,
 * limits, verification, and adapters live in `lib/ai/**`.
 */
export async function askAssistant(
  question: string,
  locale: Locale = "ar",
  options: AskAssistantOptions = {},
): Promise<AIReply> {
  return askAssistantService(
    question,
    locale,
    getRepositories().catalog,
    options,
  );
}
