import { afterEach, describe, expect, it, vi } from "vitest";

import { askAssistant } from "@/lib/ai/service";
import {
  MAX_HISTORY_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  type ChatMessage,
} from "@/lib/ai/policy";
import type { AIInput, AIProvider, AIReply } from "@/lib/ai/provider";
import type { Doctor, Service } from "@/lib/domain/types";
import type { CatalogRepository } from "@/lib/repositories/ports";

const doctors: Doctor[] = [
  {
    id: "d1",
    name: "د. سارة العتيبي",
    title: "استشارية",
    departmentId: "dep1",
    bio: "",
    image: "/images/doctor-1.jpg",
    languages: ["العربية"],
    sessionTypes: ["in_person", "online"],
    gender: "female",
    yearsExperience: 10,
    isActive: true,
  },
];

const services: Service[] = [
  {
    id: "s1",
    name: "الاستشارة الأولى",
    description: "تقييم أولي",
    durationMin: 50,
    isActive: true,
  },
];

function catalog(): CatalogRepository {
  return {
    listDoctors: vi.fn(async () => doctors),
    listServices: vi.fn(async () => services),
  } as unknown as CatalogRepository;
}

function fakeProvider(
  reply: AIReply | (() => Promise<AIReply>) = {
    text: "يمكنك الحجز من صفحة /book.",
    provider: "fake",
  },
): AIProvider & { chat: ReturnType<typeof vi.fn> } {
  return {
    id: "fake",
    chat: vi.fn(async (_input: AIInput) =>
      typeof reply === "function" ? reply() : reply,
    ),
  };
}

function priorUserMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, index) => ({
    role: "user" as const,
    content: `سؤال ${index + 1}`,
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AI service — guardrails", () => {
  it("short-circuits emergencies before touching catalog or provider", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("أفكر في الانتحار", "ar", repo, {
      provider,
    });

    expect(reply.provider).toBe("guardrail");
    expect(repo.listDoctors).not.toHaveBeenCalled();
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it("refuses diagnosis requests without calling the provider", async () => {
    const provider = fakeProvider();

    const reply = await askAssistant("هل عندي اكتئاب؟", "ar", catalog(), {
      provider,
    });

    expect(reply.provider).toBe("guardrail");
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it("asks for a question when the input is empty", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("   ", "ar", repo, { provider });

    expect(reply.provider).toBe("guardrail");
    expect(provider.chat).not.toHaveBeenCalled();
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("redacts email addresses and phone numbers before calling the provider", async () => {
    const provider = fakeProvider();

    await askAssistant(
      "راسلني على test@example.com أو 0551111111",
      "ar",
      catalog(),
      { provider },
    );

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    expect(input.question).not.toContain("test@example.com");
    expect(input.question).not.toContain("0551111111");
  });

  it("redacts a Saudi mobile truncated at the 600-char boundary before provider forwarding", async () => {
    const provider = fakeProvider();
    const message = `${"a".repeat(591)}0551111111`;

    await askAssistant(message, "ar", catalog(), { provider });

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    expect(input.question).not.toMatch(/0?5\d{7,}/);
    expect(input.question).toContain("[جوال محذوف]");
  });

  it("redacts PII from every history message (user and assistant) before the provider", async () => {
    const provider = fakeProvider();
    const history: ChatMessage[] = [
      {
        role: "user",
        content: "راسلني على user@example.com أو 0551111111",
      },
      {
        role: "assistant",
        content: "تواصل معي على helper@example.com أو 0502222222",
      },
    ];

    await askAssistant("كيف أحجز؟", "ar", catalog(), { provider, history });

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    const sent = JSON.stringify(input);
    expect(sent).not.toContain("user@example.com");
    expect(sent).not.toContain("0551111111");
    expect(sent).not.toContain("helper@example.com");
    expect(sent).not.toContain("0502222222");
    expect(input.history?.[0]?.content).toContain("[بريد محذوف]");
    expect(input.history?.[0]?.content).toContain("[جوال محذوف]");
    expect(input.history?.[1]?.content).toContain("[بريد محذوف]");
    expect(input.history?.[1]?.content).toContain("[جوال محذوف]");
  });

  it("clamps history count and message length before the provider", async () => {
    const provider = fakeProvider();
    const longContent = "a".repeat(MAX_HISTORY_MESSAGE_CHARS + 500);
    const history: ChatMessage[] = [
      ...Array.from({ length: MAX_HISTORY_MESSAGES }, (_, index) => ({
        role: "assistant" as const,
        content: `reply ${index}`,
      })),
      { role: "assistant", content: "older reply" },
      { role: "user", content: longContent },
    ];

    await askAssistant("كيف أحجز؟", "ar", catalog(), { provider, history });

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    expect(input.history).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(input.history?.[MAX_HISTORY_MESSAGES - 1]?.content.length).toBe(
      MAX_HISTORY_MESSAGE_CHARS,
    );
  });

  it("answers emergencies even when the server-side question limit is reached", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("Suicide", "en", repo, {
      provider,
      history: priorUserMessages(6),
    });

    expect(reply.provider).toBe("guardrail");
    expect(provider.chat).not.toHaveBeenCalled();
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("answers emergencies on question 7+ via the cookie prior count", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("EMERGENCY", "en", repo, {
      provider,
      priorQuestionCount: 6,
    });

    expect(reply.provider).toBe("guardrail");
    expect(reply.text).not.toMatch(/maximum of 6 questions/i);
    expect(provider.chat).not.toHaveBeenCalled();
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });
});

describe("AI service — provider orchestration", () => {
  it("answers through the injected provider with localized catalog context", async () => {
    const repo = catalog();
    const provider = fakeProvider({
      text: "Choose a service on /book.",
      provider: "fake",
    });

    const reply = await askAssistant("How do I book?", "en", repo, { provider });

    expect(reply).toEqual({
      text: "Choose a service on /book.",
      provider: "fake",
    });
    expect(repo.listDoctors).toHaveBeenCalledTimes(1);
    expect(repo.listServices).toHaveBeenCalledTimes(1);

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    expect(input.language).toBe("English");
    expect(input.locale).toBe("en");
    expect(input.context).toContain("Available doctors:");
    expect(input.history).toEqual([]);
  });

  it("forwards conversation history to the provider", async () => {
    const provider = fakeProvider();
    const history: ChatMessage[] = [
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
    ];

    await askAssistant("q2", "ar", catalog(), { provider, history });

    const input = provider.chat.mock.calls[0]?.[0] as AIInput;
    expect(input.history).toEqual(history);
  });

  it("returns the localized unavailable fallback when no provider is configured", async () => {
    const repo = catalog();

    const reply = await askAssistant("كيف أحجز؟", "ar", repo, {
      provider: null,
    });

    expect(reply.provider).toBe("unavailable");
    expect(reply.handoff).toBe("both");
    expect(reply.text).toContain("/book");
    expect(reply.text).toContain("/appointments");
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("returns the unavailable fallback in English", async () => {
    const reply = await askAssistant("How do I book?", "en", catalog(), {
      provider: null,
    });

    expect(reply.provider).toBe("unavailable");
    expect(reply.handoff).toBe("both");
    expect(reply.text).toContain("/book");
    expect(reply.text).toContain("/appointments");
    expect(reply.text).toMatch(/unavailable/i);
  });

  it("returns the fallback when the provider throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const provider = fakeProvider(async () => {
      throw new Error("Gemini 503");
    });

    const reply = await askAssistant("كيف أحجز؟", "ar", catalog(), {
      provider,
    });

    expect(reply.provider).toBe("unavailable");
    expect(reply.handoff).toBe("both");
    expect(console.error).toHaveBeenCalled();
  });

  it("rejects provider replies that claim a booking was completed", async () => {
    const provider = fakeProvider({
      text: "تم الحجز بنجاح، موعدك غدًا الساعة 5.",
      provider: "fake",
    });

    const reply = await askAssistant("كيف أحجز؟", "ar", catalog(), {
      provider,
    });

    expect(reply.provider).toBe("unavailable");
    expect(reply.handoff).toBe("both");
    expect(reply.text).not.toContain("تم الحجز");
  });
});

describe("AI service — conversation limits and handoff", () => {
  it("allows questions 1 through 6 to reach the provider", async () => {
    for (let prior = 0; prior < 6; prior += 1) {
      const provider = fakeProvider();
      const reply = await askAssistant("سؤال؟", "ar", catalog(), {
        provider,
        history: priorUserMessages(prior),
      });

      expect(provider.chat).toHaveBeenCalledTimes(1);
      expect(reply.provider).toBe("fake");
    }
  });

  it("returns a limit reply on question 7 without calling catalog or provider", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("سؤال سابع؟", "ar", repo, {
      provider,
      history: priorUserMessages(6),
    });

    expect(reply.provider).toBe("limit");
    expect(reply.handoff).toBe("both");
    expect(reply.text).toContain("/book");
    expect(reply.text).toContain("/appointments");
    expect(provider.chat).not.toHaveBeenCalled();
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("localizes the limit reply", async () => {
    const reply = await askAssistant("Question seven?", "en", catalog(), {
      provider: fakeProvider(),
      history: priorUserMessages(6),
    });

    expect(reply.provider).toBe("limit");
    expect(reply.text).toMatch(/6 questions/i);
    expect(reply.text).toContain("/book");
    expect(reply.text).toContain("/appointments");
  });

  it("attaches a both handoff from the third question onward", async () => {
    const provider = fakeProvider();

    const reply = await askAssistant("سؤال ثالث؟", "ar", catalog(), {
      provider,
      history: priorUserMessages(2),
    });

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(reply.provider).toBe("fake");
    expect(reply.handoff).toBe("both");
  });

  it("attaches a both handoff when one message has multiple question marks", async () => {
    const provider = fakeProvider();

    const reply = await askAssistant(
      "ما الخدمة المناسبة؟ وهل يوجد طبيب متاح؟",
      "ar",
      catalog(),
      { provider },
    );

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(reply.handoff).toBe("both");
  });

  it("does not attach a handoff on a single early question", async () => {
    const provider = fakeProvider();

    const reply = await askAssistant("كيف أحجز؟", "ar", catalog(), {
      provider,
    });

    expect(reply.provider).toBe("fake");
    expect(reply.handoff).toBeUndefined();
  });

  it("limits when the server-side prior count reaches the maximum", async () => {
    const repo = catalog();
    const provider = fakeProvider();

    const reply = await askAssistant("سؤال سابع؟", "ar", repo, {
      provider,
      priorQuestionCount: 6,
    });

    expect(reply.provider).toBe("limit");
    expect(reply.handoff).toBe("both");
    expect(provider.chat).not.toHaveBeenCalled();
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("allows questions while the combined prior count stays within the maximum", async () => {
    const provider = fakeProvider();

    const reply = await askAssistant("سؤال؟", "ar", catalog(), {
      provider,
      history: priorUserMessages(1),
      priorQuestionCount: 4,
    });

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(reply.provider).toBe("fake");
    expect(reply.handoff).toBe("both");
  });
});
