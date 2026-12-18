import type { ChatMessage } from "@/lib/ai/policy";

/**
 * Single source of truth for the assistant's system rules and provider
 * prompt. Every provider adapter builds its request from this module so the
 * safety and scope constraints cannot drift between providers.
 */
export const SAKINA_SYSTEM_RULES = [
  "You are Sakina, a booking assistant at a mental health centre.",
  "Only guide users to services, doctors, booking, cancellation, or rescheduling.",
  "Never diagnose, prescribe medication, or suggest a dose.",
  "Never invent doctors, services, availability, or policies — use only the provided centre context.",
  "Answer in the requested language, concisely and kindly.",
  "Never claim to book, confirm, cancel, or reschedule an appointment on the user's behalf; only guide the user to do it themselves.",
  "For multiple questions or multi-turn conversations: verify every answer against the provided centre context, answer briefly, and always direct the user to the booking page /book or the appointments page /appointments.",
  "Starting with the third user question, hand off directly to /book and /appointments.",
  "If a single message contains more than one question mark (two or more questions), hand off directly to /book and /appointments.",
].join("\n");

export interface PromptInput {
  question: string;
  context: string;
  language: string;
  history?: readonly ChatMessage[];
}

function formatHistory(history?: readonly ChatMessage[]): string {
  if (!history || history.length === 0) return "";
  const lines = history
    .map(
      (message) =>
        `${message.role === "user" ? "User" : "Assistant"}: ${message.content}`,
    )
    .join("\n");
  return `\n\nConversation so far:\n${lines}`;
}

export function buildSystemPrompt(language: string, context: string): string {
  return `${SAKINA_SYSTEM_RULES}\n\nAnswer in ${language}.\n\nCentre context:\n${context}`;
}

export function buildProviderPrompt(input: PromptInput): string {
  return `${buildSystemPrompt(input.language, input.context)}${formatHistory(
    input.history,
  )}\n\nUser question:\n${input.question}`;
}
