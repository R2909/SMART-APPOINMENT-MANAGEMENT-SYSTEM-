/**
 * Pure conversation-limit policy for the assistant.
 *
 * Kept free of server/UI imports so it can be shared by validation schemas,
 * tests, and the service without side effects.
 */

export const MAX_MESSAGE_CHARS = 600;
export const MAX_CONVERSATION_QUESTIONS = 6;
export const DIRECT_HANDOFF_AFTER = 3;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_HISTORY_MESSAGE_CHARS = 1000;

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ConversationLimitInput {
  message: string;
  history?: readonly ChatMessage[];
  /**
   * Server-known count of prior questions (e.g. from the session cookie).
   * The effective count is the maximum of this and the history user count.
   */
  priorQuestionCount?: number;
}

export interface ConversationLimits {
  /** 1-based index of the current user question. */
  questionNumber: number;
  /** True once the conversation exceeds the allowed question count. */
  limited: boolean;
  /** True when the assistant should hand off to booking/appointments. */
  handoff: boolean;
}

export function countPriorQuestions(
  history: readonly ChatMessage[] = [],
): number {
  return history.filter((message) => message.role === "user").length;
}

export function countQuestionMarks(text: string): number {
  return (text.match(/[?؟]/g) ?? []).length;
}

export function evaluateConversationLimits({
  message,
  history = [],
  priorQuestionCount = 0,
}: ConversationLimitInput): ConversationLimits {
  const priorQuestions = Math.max(
    countPriorQuestions(history),
    Number.isFinite(priorQuestionCount) ? Math.max(0, Math.trunc(priorQuestionCount)) : 0,
  );
  const questionNumber = priorQuestions + 1;
  return {
    questionNumber,
    limited: questionNumber > MAX_CONVERSATION_QUESTIONS,
    handoff:
      questionNumber >= DIRECT_HANDOFF_AFTER ||
      countQuestionMarks(message) > 1,
  };
}

/* ------------------------------------------------------------------------- */
/* Server-side question budget cookie                                        */
/* ------------------------------------------------------------------------- */

export const AI_TURNS_COOKIE = "sakina_ai_turns";
export const QUESTION_BUDGET_WINDOW_MS = 30 * 60 * 1000;

export interface QuestionBudget {
  /** Number of prior questions recorded in this window. */
  count: number;
  /** Epoch milliseconds when the current window expires. */
  resetAt: number;
}

export function parseQuestionBudgetCookie(
  raw: string | undefined,
  nowMs: number,
): QuestionBudget {
  const fresh: QuestionBudget = {
    count: 0,
    resetAt: nowMs + QUESTION_BUDGET_WINDOW_MS,
  };
  if (!raw) return fresh;

  const match = /^(\d{1,6})\.(\d{10,16})$/.exec(raw.trim());
  if (!match) return fresh;

  const count = Number(match[1]);
  const resetAt = Number(match[2]);
  if (
    !Number.isSafeInteger(count) ||
    !Number.isSafeInteger(resetAt) ||
    resetAt <= nowMs ||
    resetAt > nowMs + QUESTION_BUDGET_WINDOW_MS
  ) {
    return fresh;
  }

  return {
    count: Math.min(count, MAX_CONVERSATION_QUESTIONS),
    resetAt,
  };
}

export function formatQuestionBudgetCookie(budget: QuestionBudget): string {
  return `${budget.count}.${budget.resetAt}`;
}

/**
 * Records an answered question. Restarts the window when it has expired and
 * catches up to `usedQuestions` (the effective question number) so dropping
 * client history cannot bypass the server budget.
 */
export function incrementQuestionBudget(
  budget: QuestionBudget,
  nowMs: number,
  usedQuestions = budget.count + 1,
): QuestionBudget {
  const base =
    budget.resetAt <= nowMs
      ? parseQuestionBudgetCookie(undefined, nowMs)
      : budget;
  const requested = Number.isFinite(usedQuestions)
    ? Math.max(1, Math.trunc(usedQuestions))
    : base.count + 1;
  const nextCount = Math.max(base.count + 1, requested);

  return {
    count: Math.min(nextCount, MAX_CONVERSATION_QUESTIONS),
    resetAt: base.resetAt,
  };
}
