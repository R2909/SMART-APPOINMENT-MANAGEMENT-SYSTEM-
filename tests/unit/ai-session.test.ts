import { describe, expect, it } from "vitest";

import {
  incrementQuestionBudget,
  QUESTION_BUDGET_WINDOW_MS,
} from "@/lib/ai/policy";
import {
  formatSignedQuestionBudgetCookie,
  parseSignedQuestionBudgetCookie,
} from "@/lib/ai/session";

const SECRET = "test-auth-secret-for-cookie-signing";
const NOW = 1_700_000_000_000;
const RESET = NOW + QUESTION_BUDGET_WINDOW_MS;
const BUDGET = { count: 3, resetAt: RESET };

describe("signed question budget cookie (N3)", () => {
  it("signs and verifies a valid budget", () => {
    const raw = formatSignedQuestionBudgetCookie(BUDGET, SECRET);

    expect(raw.split(".")).toHaveLength(3);
    expect(parseSignedQuestionBudgetCookie(raw, NOW, SECRET)).toEqual(BUDGET);
  });

  it("ignores unsigned, malformed, and wrong-secret cookies", () => {
    const fresh = { count: 0, resetAt: NOW + QUESTION_BUDGET_WINDOW_MS };
    const signed = formatSignedQuestionBudgetCookie(BUDGET, SECRET);

    expect(parseSignedQuestionBudgetCookie(undefined, NOW, SECRET)).toEqual(
      fresh,
    );
    expect(parseSignedQuestionBudgetCookie("3.1700000000000", NOW, SECRET)).toEqual(
      fresh,
    );
    expect(
      parseSignedQuestionBudgetCookie(signed, NOW, "wrong-secret"),
    ).toEqual(fresh);
    expect(parseSignedQuestionBudgetCookie(signed, NOW, undefined)).toEqual(
      fresh,
    );
  });

  it("rejects tampered count, reset time, and signature", () => {
    const raw = formatSignedQuestionBudgetCookie(BUDGET, SECRET);
    const [count, resetAt, signature] = raw.split(".");
    const fresh = { count: 0, resetAt: NOW + QUESTION_BUDGET_WINDOW_MS };

    expect(
      parseSignedQuestionBudgetCookie(
        `${Number(count) + 1}.${resetAt}.${signature}`,
        NOW,
        SECRET,
      ),
    ).toEqual(fresh);
    expect(
      parseSignedQuestionBudgetCookie(
        `${count}.${Number(resetAt) + 1000}.${signature}`,
        NOW,
        SECRET,
      ),
    ).toEqual(fresh);
    expect(
      parseSignedQuestionBudgetCookie(
        `${count}.${resetAt}.${signature.replace(/.$/, "0")}`,
        NOW,
        SECRET,
      ),
    ).toEqual(fresh);
    expect(
      parseSignedQuestionBudgetCookie(`${count}.${resetAt}.short`, NOW, SECRET),
    ).toEqual(fresh);
  });

  it("rejects an expired or out-of-window signed cookie", () => {
    const expired = formatSignedQuestionBudgetCookie(
      { count: 3, resetAt: NOW - 1 },
      SECRET,
    );
    const tooFar = formatSignedQuestionBudgetCookie(
      { count: 3, resetAt: NOW + QUESTION_BUDGET_WINDOW_MS + 1 },
      SECRET,
    );
    const fresh = { count: 0, resetAt: NOW + QUESTION_BUDGET_WINDOW_MS };

    expect(parseSignedQuestionBudgetCookie(expired, NOW, SECRET)).toEqual(
      fresh,
    );
    expect(parseSignedQuestionBudgetCookie(tooFar, NOW, SECRET)).toEqual(fresh);
  });

  it("keeps increments signed and verifiable", () => {
    const next = incrementQuestionBudget(BUDGET, NOW, 4);
    const raw = formatSignedQuestionBudgetCookie(next, SECRET);

    expect(parseSignedQuestionBudgetCookie(raw, NOW, SECRET)).toEqual({
      count: 4,
      resetAt: RESET,
    });
  });
});
