import { describe, expect, it } from "vitest";

import { localizeNotificationTemplate } from "@/lib/i18n/data";

// Pure-function coverage for the patient inbox (#26) / admin outbox label
// mapping in `lib/i18n/data.ts`. The template ids below are every template the
// app actually emits (lib/notifications/factories/*, lib/notifications/worker.ts).
// No clock, network, or shared state is involved.
const KNOWN_TEMPLATES: Array<{
  template: string;
  ar: string;
  en: string;
  tr: string;
}> = [
  {
    template: "appointment.pending",
    ar: "طلب بانتظار الموافقة",
    en: "Pending request",
    tr: "Onay bekleyen talep",
  },
  {
    template: "appointment.confirmed",
    ar: "تم تأكيد الموعد",
    en: "Appointment confirmed",
    tr: "Randevu onaylandı",
  },
  {
    template: "appointment.cancelled",
    ar: "تم إلغاء الموعد",
    en: "Appointment cancelled",
    tr: "Randevu iptal edildi",
  },
  {
    template: "appointment.rescheduled",
    ar: "تمت إعادة جدولة الموعد",
    en: "Appointment rescheduled",
    tr: "Randevu yeniden planlandı",
  },
  {
    template: "appointment.reminder",
    ar: "تذكير بالموعد",
    en: "Appointment reminder",
    tr: "Randevu hatırlatması",
  },
  {
    template: "appointment.reminder.24h",
    ar: "تذكير بالموعد",
    en: "Appointment reminder",
    tr: "Randevu hatırlatması",
  },
  {
    template: "appointment.reminder.1h",
    ar: "تذكير بالموعد",
    en: "Appointment reminder",
    tr: "Randevu hatırlatması",
  },
  {
    template: "appointment.completed",
    ar: "تم إكمال الموعد",
    en: "Appointment completed",
    tr: "Randevu tamamlandı",
  },
  {
    template: "appointment.no_show",
    ar: "تم تسجيل عدم الحضور",
    en: "No-show recorded",
    tr: "Gelmedi olarak kaydedildi",
  },
  {
    template: "appointment.rejected",
    ar: "تم رفض الطلب",
    en: "Request rejected",
    tr: "Talep reddedildi",
  },
];

describe("localizeNotificationTemplate — emitted templates (#26)", () => {
  it("maps every known template to its Arabic label", () => {
    for (const entry of KNOWN_TEMPLATES) {
      expect(localizeNotificationTemplate(entry.template, "ar")).toBe(entry.ar);
    }
  });

  it("translates every known template for en and tr", () => {
    for (const entry of KNOWN_TEMPLATES) {
      expect(localizeNotificationTemplate(entry.template, "en")).toBe(entry.en);
      expect(localizeNotificationTemplate(entry.template, "tr")).toBe(entry.tr);
    }
  });

  it("never returns the raw template id for a known template", () => {
    for (const entry of KNOWN_TEMPLATES) {
      for (const locale of ["ar", "en", "tr"] as const) {
        expect(localizeNotificationTemplate(entry.template, locale)).not.toBe(
          entry.template,
        );
      }
    }
  });

  it("falls back to the raw template for unknown ids and keeps the locale", () => {
    expect(localizeNotificationTemplate("appointment.unknown", "ar")).toBe(
      "appointment.unknown",
    );
    expect(localizeNotificationTemplate("appointment.unknown", "en")).toBe(
      "appointment.unknown",
    );
    expect(localizeNotificationTemplate("", "en")).toBe("");
  });
});

describe("localizeNotificationTemplate — appointment.rejected (#63)", () => {
  // `appointment.rejected` is emitted by rejected.factory.ts:17,24 and mapped
  // to the existing "تم رفض الطلب" key in lib/i18n/data.ts.
  it("localizes appointment.rejected instead of returning the raw id", () => {
    expect(localizeNotificationTemplate("appointment.rejected", "ar")).toBe(
      "تم رفض الطلب",
    );
    expect(localizeNotificationTemplate("appointment.rejected", "en")).toBe(
      "Request rejected",
    );
    expect(localizeNotificationTemplate("appointment.rejected", "tr")).toBe(
      "Talep reddedildi",
    );
  });
});
