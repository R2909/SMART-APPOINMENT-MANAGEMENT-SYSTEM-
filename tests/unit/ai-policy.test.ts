import { describe, expect, it } from "vitest";

import {
  countPriorQuestions,
  countQuestionMarks,
  DIRECT_HANDOFF_AFTER,
  evaluateConversationLimits,
  formatQuestionBudgetCookie,
  incrementQuestionBudget,
  MAX_CONVERSATION_QUESTIONS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
  parseQuestionBudgetCookie,
  QUESTION_BUDGET_WINDOW_MS,
  type ChatMessage,
} from "@/lib/ai/policy";
import { askAssistantSchema } from "@/lib/validation/schemas";

function priorUserMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, index) => ({
    role: "user" as const,
    content: `سؤال ${index + 1}`,
  }));
}

describe("AI policy constants", () => {
  it("matches the documented limits", () => {
    expect(MAX_MESSAGE_CHARS).toBe(600);
    expect(MAX_CONVERSATION_QUESTIONS).toBe(6);
    expect(DIRECT_HANDOFF_AFTER).toBe(3);
    expect(MAX_HISTORY_MESSAGES).toBe(20);
  });
});

describe("countPriorQuestions", () => {
  it("counts only user messages", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "q2" },
    ];
    expect(countPriorQuestions(history)).toBe(2);
    expect(countPriorQuestions()).toBe(0);
  });
});

describe("countQuestionMarks", () => {
  it("counts ASCII and Arabic question marks", () => {
    expect(countQuestionMarks("كيف أحجز؟")).toBe(1);
    expect(countQuestionMarks("كيف أحجز؟ وما الطبيب؟")).toBe(2);
    expect(countQuestionMarks("How? Why? When?")).toBe(3);
    expect(countQuestionMarks("بدون علامة")).toBe(0);
  });
});

describe("evaluateConversationLimits", () => {
  it("starts at question 1 with no handoff or limit", () => {
    expect(evaluateConversationLimits({ message: "كيف أحجز؟" })).toEqual({
      questionNumber: 1,
      limited: false,
      handoff: false,
    });
  });

  it("hands off on the third user question", () => {
    const limits = evaluateConversationLimits({
      message: "سؤال ثالث؟",
      history: priorUserMessages(2),
    });
    expect(limits.questionNumber).toBe(3);
    expect(limits.handoff).toBe(true);
    expect(limits.limited).toBe(false);
  });

  it("allows questions 1 through 6", () => {
    for (let prior = 0; prior < MAX_CONVERSATION_QUESTIONS; prior += 1) {
      const limits = evaluateConversationLimits({
        message: "سؤال؟",
        history: priorUserMessages(prior),
      });
      expect(limits.questionNumber).toBe(prior + 1);
      expect(limits.limited).toBe(false);
    }
  });

  it("limits question 7 and beyond", () => {
    const limits = evaluateConversationLimits({
      message: "سؤال سابع؟",
      history: priorUserMessages(MAX_CONVERSATION_QUESTIONS),
    });
    expect(limits.questionNumber).toBe(7);
    expect(limits.limited).toBe(true);
    expect(limits.handoff).toBe(true);
  });

  it("hands off when one message contains multiple question marks", () => {
    const limits = evaluateConversationLimits({
      message: "ما الخدمة المناسبة؟ وهل يوجد طبيب متاح؟",
    });
    expect(limits.questionNumber).toBe(1);
    expect(limits.limited).toBe(false);
    expect(limits.handoff).toBe(true);
  });

  it("uses the greater of server prior count and history user count", () => {
    expect(
      evaluateConversationLimits({
        message: "سؤال؟",
        history: priorUserMessages(1),
        priorQuestionCount: 4,
      }).questionNumber,
    ).toBe(5);

    const limited = evaluateConversationLimits({
      message: "سؤال سابع؟",
      history: [],
      priorQuestionCount: 6,
    });
    expect(limited.questionNumber).toBe(7);
    expect(limited.limited).toBe(true);
    expect(limited.handoff).toBe(true);
  });
});

describe("question budget cookie policy (M4)", () => {
  const NOW = 1_700_000_000_000;
  const RESET = NOW + QUESTION_BUDGET_WINDOW_MS;

  it("returns a fresh window when the cookie is missing or invalid", () => {
    expect(parseQuestionBudgetCookie(undefined, NOW)).toEqual({
      count: 0,
      resetAt: RESET,
    });
    expect(parseQuestionBudgetCookie("garbage", NOW)).toEqual({
      count: 0,
      resetAt: RESET,
    });
    expect(parseQuestionBudgetCookie(`1.${RESET}.extra`, NOW)).toEqual({
      count: 0,
      resetAt: RESET,
    });
  });

  it("parses a valid unexpired cookie and clamps tampered counts", () => {
    expect(parseQuestionBudgetCookie(`3.${RESET}`, NOW)).toEqual({
      count: 3,
      resetAt: RESET,
    });
    expect(parseQuestionBudgetCookie(`99.${RESET}`, NOW)).toEqual({
      count: MAX_CONVERSATION_QUESTIONS,
      resetAt: RESET,
    });
  });

  it("starts a fresh window when the cookie has expired or is too far in the future", () => {
    expect(parseQuestionBudgetCookie(`3.${NOW - 1}`, NOW)).toEqual({
      count: 0,
      resetAt: RESET,
    });
    expect(
      parseQuestionBudgetCookie(`3.${NOW + QUESTION_BUDGET_WINDOW_MS + 1}`, NOW),
    ).toEqual({ count: 0, resetAt: RESET });
  });

  it("formats and increments within the same window", () => {
    const budget = { count: 2, resetAt: RESET };

    expect(formatQuestionBudgetCookie(budget)).toBe(`2.${RESET}`);
    expect(incrementQuestionBudget(budget, NOW)).toEqual({
      count: 3,
      resetAt: RESET,
    });
  });

  it("catches up to the effective question number and clamps at the max", () => {
    const budget = { count: 0, resetAt: RESET };

    expect(incrementQuestionBudget(budget, NOW, 4)).toEqual({
      count: 4,
      resetAt: RESET,
    });
    expect(incrementQuestionBudget(budget, NOW, 20)).toEqual({
      count: MAX_CONVERSATION_QUESTIONS,
      resetAt: RESET,
    });
  });

  it("resets an expired budget when incrementing", () => {
    const expired = { count: 5, resetAt: NOW - 1 };

    expect(incrementQuestionBudget(expired, NOW, 1)).toEqual({
      count: 1,
      resetAt: RESET,
    });
  });
});

describe("askAssistantSchema limits", () => {
  it("accepts a 600-character message and rejects 601", () => {
    expect(
      askAssistantSchema.safeParse({ message: "a".repeat(600) }).success,
    ).toBe(true);
    expect(
      askAssistantSchema.safeParse({ message: "a".repeat(601) }).success,
    ).toBe(false);
  });

  it("accepts up to 20 history messages and rejects 21", () => {
    const history = priorUserMessages(20);
    expect(
      askAssistantSchema.safeParse({ message: "سؤال", history }).success,
    ).toBe(true);
    expect(
      askAssistantSchema.safeParse({
        message: "سؤال",
        history: priorUserMessages(21),
      }).success,
    ).toBe(false);
  });

  it("rejects a history message longer than 1000 characters", () => {
    expect(
      askAssistantSchema.safeParse({
        message: "سؤال",
        history: [{ role: "user", content: "x".repeat(1001) }],
      }).success,
    ).toBe(false);
  });
});
