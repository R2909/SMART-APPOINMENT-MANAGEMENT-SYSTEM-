import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  AI_TURNS_COOKIE,
  QUESTION_BUDGET_WINDOW_MS,
  formatQuestionBudgetCookie,
  parseQuestionBudgetCookie,
  type QuestionBudget,
} from "@/lib/ai/policy";

export { AI_TURNS_COOKIE } from "@/lib/ai/policy";

const SIGNATURE_BYTES = 32;
const SIGNATURE_HEX_LENGTH = SIGNATURE_BYTES * 2;

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Serializes a question budget as `count.resetAt.HMAC-SHA256` so the client
 * cannot forge or reset its server-side question counter.
 */
export function formatSignedQuestionBudgetCookie(
  budget: QuestionBudget,
  secret: string,
): string {
  const payload = formatQuestionBudgetCookie(budget);
  return `${payload}.${signPayload(payload, secret)}`;
}

/**
 * Verifies the HMAC with a timing-safe comparison before trusting the budget.
 * Missing secret, bad signature, malformed or expired values all fall back to
 * a fresh budget (count 0), so history remains the only trusted lower bound.
 */
export function parseSignedQuestionBudgetCookie(
  raw: string | undefined,
  nowMs: number,
  secret: string | undefined,
): QuestionBudget {
  const fresh: QuestionBudget = {
    count: 0,
    resetAt: nowMs + QUESTION_BUDGET_WINDOW_MS,
  };
  if (!raw || !secret) return fresh;

  const lastDot = raw.lastIndexOf(".");
  if (lastDot <= 0) return fresh;

  const payload = raw.slice(0, lastDot);
  const signature = raw.slice(lastDot + 1);
  if (signature.length !== SIGNATURE_HEX_LENGTH) return fresh;

  if (!/^[0-9a-f]+$/.test(signature)) return fresh;

  const expected = signPayload(payload, secret);
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) return fresh;
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) return fresh;

  return parseQuestionBudgetCookie(payload, nowMs);
}
