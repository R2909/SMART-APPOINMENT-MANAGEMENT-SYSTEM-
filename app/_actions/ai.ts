"use server";

import { cookies } from "next/headers";

import {
  countPriorQuestions,
  incrementQuestionBudget,
} from "@/lib/ai/policy";
import {
  AI_TURNS_COOKIE,
  formatSignedQuestionBudgetCookie,
  parseSignedQuestionBudgetCookie,
} from "@/lib/ai/session";
import { env } from "@/lib/config/env";
import { ok, type ActionResult } from "@/lib/contracts/action-result";
import { getLocale } from "@/lib/i18n/server";
import { askAssistant, type AIReply } from "@/lib/services/ai";
import { askAssistantSchema } from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

export type AskAssistantMessage = {
  role: "user" | "assistant";
  content: string;
};

export interface AskAssistantActionInput {
  message: string;
  history?: AskAssistantMessage[];
}

/**
 * Controller for the assistant chat. The HMAC-signed question budget cookie
 * is combined with the validated client history (max of both) so dropping
 * history or forging the cookie cannot bypass the per-conversation limit.
 * Guardrails still run first inside the service, so emergencies are answered
 * even past the limit and do not consume the budget.
 */
export async function askAssistantAction(
  input: AskAssistantActionInput | string,
): Promise<ActionResult<AIReply>> {
  const payload = typeof input === "string" ? { message: input } : input;
  const parsed = parseAction(askAssistantSchema, payload);
  if (!parsed.ok) return parsed.result;

  const locale = await getLocale();
  const cookieStore = await cookies();
  const nowMs = Date.now();
  const authSecret = env.AUTH_SECRET;

  // Without a signing secret, never trust an unsigned cookie: fall back to
  // client history only and skip persisting a budget cookie.
  const budget = authSecret
    ? parseSignedQuestionBudgetCookie(
        cookieStore.get(AI_TURNS_COOKIE)?.value,
        nowMs,
        authSecret,
      )
    : null;
  const priorQuestionCount = budget?.count ?? 0;
  const history = parsed.data.history ?? [];

  const reply = await askAssistant(parsed.data.message, locale, {
    history,
    priorQuestionCount,
  });

  const shouldPersist =
    authSecret &&
    reply.provider !== "limit" &&
    reply.provider !== "guardrail";

  if (shouldPersist) {
    const effectiveQuestionNumber =
      Math.max(priorQuestionCount, countPriorQuestions(history)) + 1;
    const baseBudget =
      budget ??
      parseSignedQuestionBudgetCookie(undefined, nowMs, authSecret);
    const nextBudget = incrementQuestionBudget(
      baseBudget,
      nowMs,
      effectiveQuestionNumber,
    );
    cookieStore.set({
      name: AI_TURNS_COOKIE,
      value: formatSignedQuestionBudgetCookie(nextBudget, authSecret),
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.max(
        1,
        Math.ceil((nextBudget.resetAt - nowMs) / 1000),
      ),
    });
  }

  return ok(reply);
}
