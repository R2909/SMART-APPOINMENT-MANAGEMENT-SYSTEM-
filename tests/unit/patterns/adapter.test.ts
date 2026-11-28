import { afterEach, describe, expect, it, vi } from "vitest";

import { GeminiAdapter } from "@/lib/ai/adapters/gemini.adapter";
import { MockAdapter } from "@/lib/ai/adapters/mock.adapter";
import { OpenAIAdapter } from "@/lib/ai/adapters/openai.adapter";
import { guardrailReply, redact } from "@/lib/ai/guardrails";
import type { AIInput } from "@/lib/ai/provider";

const input: AIInput = {
  question: "كيف أحجز موعدًا؟",
  context: "عيادة سكينة",
  language: "Arabic",
  locale: "ar",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Adapter — AI providers", () => {
  it("maps the OpenAI request and response to the AIProvider contract", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: "مرحبًا" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const reply = await new OpenAIAdapter("test-key", "gpt-test").chat(input);

    expect(reply).toEqual({ text: "مرحبًا", provider: "openai" });
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.openai.com/v1/chat/completions");
    expect(JSON.parse(String(call[1].body)).model).toBe("gpt-test");
  });

  it("maps the Gemini request and response to the AIProvider contract", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "أهلًا" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const reply = await new GeminiAdapter("gemini-key", "gemini-test").chat(
      input,
    );

    expect(reply).toEqual({ text: "أهلًا", provider: "gemini" });
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toContain("gemini-test:generateContent");
  });

  it("returns the deterministic mock reply without network access", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const reply = await new MockAdapter().chat(input);

    expect(reply.provider).toBe("mock");
    expect(reply.text.length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses diagnosis and short-circuits emergencies", () => {
    expect(guardrailReply("هل عندي اكتئاب؟", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("أفكر في الانتحار", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("كيف أحجز؟", "ar")).toBeNull();
  });

  it("redacts email addresses and phone numbers", () => {
    const safe = redact("راسلني على test@example.com أو 0551111111");
    expect(safe).not.toContain("test@example.com");
    expect(safe).not.toContain("0551111111");
  });
});
