import { beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  cookieStore: {
    get: vi.fn(),
    set: vi.fn(),
  },
  askAssistant: vi.fn(),
  env: {
    AUTH_SECRET: "test-auth-secret-for-cookie-signing" as string | undefined,
  },
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => hoisted.cookieStore),
}));

vi.mock("@/lib/i18n/server", () => ({
  getLocale: vi.fn(async () => "ar"),
}));

vi.mock("@/lib/services/ai", () => ({
  askAssistant: hoisted.askAssistant,
}));

vi.mock("@/lib/config/env", () => ({ env: hoisted.env }));

import { askAssistantAction } from "@/app/_actions/ai";
import { AI_TURNS_COOKIE, QUESTION_BUDGET_WINDOW_MS } from "@/lib/ai/policy";
import {
  formatSignedQuestionBudgetCookie,
  parseSignedQuestionBudgetCookie,
} from "@/lib/ai/session";

const SECRET = "test-auth-secret-for-cookie-signing";
const SIGNED_COOKIE_PATTERN = /^\d+\.\d+\.[0-9a-f]{64}$/;

beforeEach(() => {
  hoisted.env.AUTH_SECRET = SECRET;
  hoisted.cookieStore.get.mockReset();
  hoisted.cookieStore.set.mockReset();
  hoisted.askAssistant.mockReset();
});

describe("askAssistantAction — server-side question budget (M4/N3)", () => {
  it("returns a validation error for empty messages without calling the service", async () => {
    const result = await askAssistantAction({ message: "   " });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_INPUT");
    }
    expect(hoisted.askAssistant).not.toHaveBeenCalled();
    expect(hoisted.cookieStore.set).not.toHaveBeenCalled();
  });

  it("trusts a signed cookie and persists the incremented signed budget", async () => {
    const now = Date.now();
    const resetAt = now + QUESTION_BUDGET_WINDOW_MS;
    const initial = formatSignedQuestionBudgetCookie(
      { count: 2, resetAt },
      SECRET,
    );
    hoisted.cookieStore.get.mockReturnValue({ value: initial });
    hoisted.askAssistant.mockResolvedValue({
      text: "guidance",
      provider: "fake",
    });

    const result = await askAssistantAction({ message: "كيف أحجز؟" });

    expect(result).toEqual({
      ok: true,
      data: { text: "guidance", provider: "fake" },
    });
    expect(hoisted.askAssistant).toHaveBeenCalledWith(
      "كيف أحجز؟",
      "ar",
      { history: [], priorQuestionCount: 2 },
    );
    expect(hoisted.cookieStore.set).toHaveBeenCalledTimes(1);
    const cookie = hoisted.cookieStore.set.mock.calls[0]?.[0] as {
      name: string;
      value: string;
      httpOnly: boolean;
      sameSite: string;
      secure: boolean;
      path: string;
      maxAge: number;
    };
    expect(cookie.name).toBe(AI_TURNS_COOKIE);
    expect(cookie.value).toMatch(SIGNED_COOKIE_PATTERN);
    expect(parseSignedQuestionBudgetCookie(cookie.value, now, SECRET)).toEqual(
      { count: 3, resetAt },
    );
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("lax");
    expect(cookie.path).toBe("/");
    expect(cookie.maxAge).toBeGreaterThan(0);
    expect(cookie.maxAge).toBeLessThanOrEqual(
      QUESTION_BUDGET_WINDOW_MS / 1000,
    );
  });

  it("ignores an unsigned or tampered cookie and falls back to history count", async () => {
    const resetAt = Date.now() + QUESTION_BUDGET_WINDOW_MS;
    hoisted.cookieStore.get.mockReturnValue({
      value: `6.${resetAt}`, // unsigned forgery attempt
    });
    hoisted.askAssistant.mockResolvedValue({
      text: "guidance",
      provider: "fake",
    });

    await askAssistantAction({ message: "كيف أحجز؟" });

    expect(hoisted.askAssistant).toHaveBeenCalledWith("كيف أحجز؟", "ar", {
      history: [],
      priorQuestionCount: 0,
    });
    const cookie = hoisted.cookieStore.set.mock.calls[0]?.[0] as {
      value: string;
    };
    expect(parseSignedQuestionBudgetCookie(cookie.value, Date.now(), SECRET))
      .toMatchObject({ count: 1 });
  });

  it("does not trust cookies or persist one when AUTH_SECRET is missing", async () => {
    hoisted.env.AUTH_SECRET = undefined;
    const resetAt = Date.now() + QUESTION_BUDGET_WINDOW_MS;
    hoisted.cookieStore.get.mockReturnValue({
      value: formatSignedQuestionBudgetCookie({ count: 5, resetAt }, SECRET),
    });
    hoisted.askAssistant.mockResolvedValue({
      text: "guidance",
      provider: "fake",
    });

    await askAssistantAction({ message: "كيف أحجز؟" });

    expect(hoisted.askAssistant).toHaveBeenCalledWith("كيف أحجز؟", "ar", {
      history: [],
      priorQuestionCount: 0,
    });
    expect(hoisted.cookieStore.set).not.toHaveBeenCalled();
  });

  it("does not persist the cookie when the service returns a limit reply", async () => {
    hoisted.cookieStore.get.mockReturnValue(undefined);
    hoisted.askAssistant.mockResolvedValue({
      text: "limit",
      provider: "limit",
      handoff: "both",
    });

    const result = await askAssistantAction({ message: "سؤال سابع؟" });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.provider).toBe("limit");
    }
    expect(hoisted.cookieStore.set).not.toHaveBeenCalled();
  });

  it("does not burn budget for guardrail safety replies", async () => {
    hoisted.cookieStore.get.mockReturnValue(undefined);
    hoisted.askAssistant.mockResolvedValue({
      text: "emergency guidance",
      provider: "guardrail",
    });

    const result = await askAssistantAction({ message: "أفكر في الانتحار" });

    expect(result.ok).toBe(true);
    expect(hoisted.cookieStore.set).not.toHaveBeenCalled();
  });

  it("catches the cookie up to client history so dropping it cannot reset the budget", async () => {
    hoisted.cookieStore.get.mockReturnValue(undefined);
    hoisted.askAssistant.mockResolvedValue({
      text: "guidance",
      provider: "fake",
    });
    const history = [
      { role: "user" as const, content: "q1" },
      { role: "assistant" as const, content: "a1" },
      { role: "user" as const, content: "q2" },
      { role: "assistant" as const, content: "a2" },
      { role: "user" as const, content: "q3" },
    ];

    await askAssistantAction({ message: "q4", history });

    expect(hoisted.askAssistant).toHaveBeenCalledWith("q4", "ar", {
      history,
      priorQuestionCount: 0,
    });
    const cookie = hoisted.cookieStore.set.mock.calls[0]?.[0] as {
      value: string;
    };
    expect(parseSignedQuestionBudgetCookie(cookie.value, Date.now(), SECRET))
      .toMatchObject({ count: 4 });
  });
});
