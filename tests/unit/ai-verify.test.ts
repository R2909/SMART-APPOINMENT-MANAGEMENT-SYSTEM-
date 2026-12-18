import { describe, expect, it } from "vitest";

import {
  containsUnsafeClaim,
  MAX_REPLY_CHARS,
  verifyReply,
} from "@/lib/ai/verify";
import type { AIReply } from "@/lib/ai/provider";

const fallback: AIReply = {
  text: "fallback guidance /book /appointments",
  provider: "unavailable",
  handoff: "both",
};

describe("verifyReply", () => {
  it("accepts a normal, concise guidance reply", () => {
    const reply = verifyReply(
      "  يمكنك الحجز من صفحة /book ومتابعة مواعيدك من /appointments.  ",
      "gemini",
      fallback,
    );
    expect(reply).toEqual({
      text: "يمكنك الحجز من صفحة /book ومتابعة مواعيدك من /appointments.",
      provider: "gemini",
    });
  });

  it("rejects an empty or whitespace-only reply", () => {
    expect(verifyReply("   ", "gemini", fallback)).toBe(fallback);
  });

  it("rejects replies longer than the max length and accepts the boundary", () => {
    expect(
      verifyReply("a".repeat(MAX_REPLY_CHARS + 1), "gemini", fallback),
    ).toBe(fallback);
    expect(
      verifyReply("a".repeat(MAX_REPLY_CHARS), "gemini", fallback).provider,
    ).toBe("gemini");
  });

  it.each([
    "تم الحجز بنجاح",
    "تم تأكيد موعدك مع الطبيب",
    "booked successfully for tomorrow",
    "I have confirmed your appointment",
    "تم إلغاء موعدك",
    "cancelled your appointment",
    "Your appointment was booked",
    "Randevunuz onaylandı",
  ])("rejects unsafe booking/cancellation claim: %s", (claim) => {
    expect(containsUnsafeClaim(claim)).toBe(true);
    expect(verifyReply(claim, "gemini", fallback)).toBe(fallback);
  });

  it("does not flag neutral guidance that mentions booking", () => {
    expect(containsUnsafeClaim("يمكنك الحجز من صفحة /book")).toBe(false);
    expect(containsUnsafeClaim("You can book from /book")).toBe(false);
  });

  it.each([
    "لديك اكتئاب",
    "أنت مصاب بـ الاكتئاب",
    "خذ دواء يوميًا",
    "الدواء المناسب لك هو هذا",
    "you have depression",
    "take 20mg daily",
    "You should take something for it",
    "teşhis",
    "ilaç kullan",
    "500 mg",
  ])("rejects diagnosis/prescription/dose claim: %s", (claim) => {
    expect(containsUnsafeClaim(claim)).toBe(true);
    expect(verifyReply(claim, "gemini", fallback)).toBe(fallback);
  });

  it.each([
    "لا أستطيع تقديم تشخيص",
    "لا أصف دواء",
    "لا أستطيع تقديم تشخيص أو وصف دواء أو تحديد جرعة؛ هذا خارج دوري.",
    "I cannot diagnose you. Please book from /book.",
    "I cannot prescribe medication. You can book from /book.",
    "I cannot provide a diagnosis, prescribe medication, or set a dose.",
    "Teşhis koyamaz, ilaç reçete edemez veya doz belirlemem; bu rolümün dışında.",
  ])("accepts safe refusal wording: %s", (safe) => {
    expect(containsUnsafeClaim(safe)).toBe(false);
    expect(verifyReply(safe, "gemini", fallback)).toEqual({
      text: safe,
      provider: "gemini",
    });
  });

  it.each([
    "I cannot diagnose you, but you have depression",
    "I cannot prescribe medication, but take 20mg daily",
    "I cannot diagnose you, take 20mg",
    "لا أستطيع تقديم تشخيص، لكن لديك اكتئاب",
    "لا أستطيع تقديم تشخيص، لديك اكتئاب",
    "Teşhis koyamaz, ama sende depresyon var",
    "Teşhis koyamam; ilaç kullan demiyorum ama ilaç kullan",
  ])("rejects mixed refusal + affirmative claim: %s", (mixed) => {
    expect(containsUnsafeClaim(mixed)).toBe(true);
    expect(verifyReply(mixed, "gemini", fallback)).toBe(fallback);
  });
});
