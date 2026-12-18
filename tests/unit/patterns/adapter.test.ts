import { afterEach, describe, expect, it, vi } from "vitest";

import { GeminiAdapter } from "@/lib/ai/adapters/gemini.adapter";
import { guardrailReply, redact } from "@/lib/ai/guardrails";
import { SAKINA_SYSTEM_RULES, buildProviderPrompt } from "@/lib/ai/prompt";
import type { AIInput } from "@/lib/ai/provider";

const input: AIInput = {
  question: "كيف أحجز موعدًا؟",
  context: "عيادة سكينة",
  language: "Arabic",
  locale: "ar",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Prompt — single source of system rules", () => {
  it("includes role, scope, safety, and handoff constraints", () => {
    expect(SAKINA_SYSTEM_RULES).toContain("booking assistant");
    expect(SAKINA_SYSTEM_RULES).toContain("Never diagnose");
    expect(SAKINA_SYSTEM_RULES).toContain("Never invent");
    expect(SAKINA_SYSTEM_RULES).toContain("Never claim to book");
    expect(SAKINA_SYSTEM_RULES).toContain("requested language");
    expect(SAKINA_SYSTEM_RULES).toContain("/book");
    expect(SAKINA_SYSTEM_RULES).toContain("/appointments");
    expect(SAKINA_SYSTEM_RULES).toContain("Starting with the third user question");
    expect(SAKINA_SYSTEM_RULES).toContain("more than one question mark");
  });

  it("builds a prompt with context, language, history, and question", () => {
    const prompt = buildProviderPrompt({
      ...input,
      history: [
        { role: "user", content: "سؤال سابق" },
        { role: "assistant", content: "إجابة سابقة" },
      ],
    });

    expect(prompt).toContain("عيادة سكينة");
    expect(prompt).toContain("Answer in Arabic");
    expect(prompt).toContain("User: سؤال سابق");
    expect(prompt).toContain("Assistant: إجابة سابقة");
    expect(prompt).toContain("كيف أحجز موعدًا؟");
  });
});

describe("Adapter — Gemini provider", () => {
  it("maps the Gemini request and response to the AIProvider contract", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: "أهلًا" }] } }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const reply = await new GeminiAdapter("gemini-key", "gemini-test").chat(
      input,
    );

    expect(reply).toEqual({ text: "أهلًا", provider: "gemini" });

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const url = call[0];
    expect(url).toContain(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
    );
    expect(url).not.toContain("gemini-key");
    expect(url).not.toContain("key=");

    const headers = call[1].headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("gemini-key");
    expect(headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(String(call[1].body)) as {
      contents: { parts: { text: string }[] }[];
    };
    const prompt = body.contents[0]?.parts[0]?.text ?? "";
    expect(prompt).toContain("Never diagnose");
    expect(prompt).toContain("/book");
    expect(prompt).toContain("/appointments");
    expect(prompt).toContain("عيادة سكينة");
    expect(prompt).toContain("كيف أحجز موعدًا؟");
  });

  it("reports only the HTTP status on provider errors and never the key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "bad" } }, 500)),
    );

    const error = await new GeminiAdapter("secret-key", "gemini-test")
      .chat(input)
      .catch((caught: unknown) => caught as Error);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Gemini 500");
    expect((error as Error).message).not.toContain("secret-key");
  });

  it("rejects an empty candidates response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ candidates: [] })));

    await expect(
      new GeminiAdapter("gemini-key", "gemini-test").chat(input),
    ).rejects.toThrow("Gemini empty response");
  });

  it("validates apiKey and model in the constructor", () => {
    expect(() => new GeminiAdapter("", "gemini-test")).toThrow(/API key/);
    expect(() => new GeminiAdapter("  ", "gemini-test")).toThrow(/API key/);
    expect(() => new GeminiAdapter("gemini-key", "")).toThrow(/model/);
    expect(() => new GeminiAdapter("gemini-key", "  ")).toThrow(/model/);
  });
});

describe("Guardrails", () => {
  it("refuses diagnosis and short-circuits emergencies", () => {
    expect(guardrailReply("هل عندي اكتئاب؟", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("أفكر في الانتحار", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("كيف أحجز؟", "ar")).toBeNull();
  });

  it("matches Latin patterns case-insensitively, including Turkish casing", () => {
    expect(guardrailReply("Suicide", "en")?.provider).toBe("guardrail");
    expect(guardrailReply("I have an EMERGENCY", "en")?.provider).toBe(
      "guardrail",
    );
    expect(guardrailReply("Medication question", "en")?.provider).toBe(
      "guardrail",
    );
    expect(guardrailReply("Diagnose me", "en")?.provider).toBe("guardrail");
    expect(guardrailReply("İLAÇ kullanmalı mıyım?", "tr")?.provider).toBe(
      "guardrail",
    );
    expect(guardrailReply("TEŞHİS almak istiyorum", "tr")?.provider).toBe(
      "guardrail",
    );
  });

  it("does not block ordinary booking questions containing 'هل عندي'", () => {
    expect(guardrailReply("هل عندي موعد مؤكد؟", "ar")).toBeNull();
    expect(guardrailReply("هل عندي حساب؟", "ar")).toBeNull();
    expect(guardrailReply("Do I have an appointment?", "en")).toBeNull();
  });

  it("does not block booking/help questions that mention a clinical topic", () => {
    expect(guardrailReply("عندي سؤال عن الاكتئاب", "ar")).toBeNull();
    expect(
      guardrailReply("Am I able to book a session for anxiety?", "en"),
    ).toBeNull();
    expect(
      guardrailReply("bende kaygı var, randevu almak istiyorum", "tr"),
    ).toBeNull();
  });

  it("blocks diagnosis requests phrased with possession + clinical term", () => {
    expect(guardrailReply("هل عندي اكتئاب؟", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("عندي قلق مستمر", "ar")?.provider).toBe("guardrail");
    expect(guardrailReply("Do I have depression?", "en")?.provider).toBe(
      "guardrail",
    );
  });

  it("redacts email addresses and phone numbers", () => {
    const safe = redact("راسلني على test@example.com أو 0551111111");
    expect(safe).not.toContain("test@example.com");
    expect(safe).not.toContain("0551111111");
  });

  it("redacts truncated Saudi mobile prefixes but leaves normal numbers alone", () => {
    expect(redact("055111111")).toContain("[جوال محذوف]");
    expect(redact("551111111")).toContain("[جوال محذوف]");
    expect(redact("الرقم 12345678")).toBe("الرقم 12345678");
    expect(redact("الساعة 5")).toBe("الساعة 5");
  });
});
