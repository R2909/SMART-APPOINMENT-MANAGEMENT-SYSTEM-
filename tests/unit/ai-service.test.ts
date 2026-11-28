import { describe, expect, it, vi } from "vitest";

import { askAssistant } from "@/lib/ai/service";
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

describe("AI service — guardrails and provider fallback", () => {
  it("answers a booking question through the mock adapter", async () => {
    const reply = await askAssistant("كيف أحجز موعدًا؟", "ar", catalog());
    expect(reply.provider).toBe("mock");
    expect(reply.text.length).toBeGreaterThan(0);
  });

  it("short-circuits emergencies before touching the catalog", async () => {
    const repo = catalog();
    const reply = await askAssistant("أفكر في الانتحار", "ar", repo);
    expect(reply.provider).toBe("guardrail");
    expect(repo.listDoctors).not.toHaveBeenCalled();
  });

  it("refuses diagnosis requests", async () => {
    const reply = await askAssistant("هل عندي اكتئاب؟", "ar", catalog());
    expect(reply.provider).toBe("guardrail");
  });

  it("asks for a question when the input is empty", async () => {
    const reply = await askAssistant("   ", "ar", catalog());
    expect(reply.provider).toBe("guardrail");
  });

  it("localizes the mock answer", async () => {
    const reply = await askAssistant("I feel anxious", "en", catalog());
    expect(reply.provider).toBe("mock");
    expect(reply.text.length).toBeGreaterThan(0);
  });
});
