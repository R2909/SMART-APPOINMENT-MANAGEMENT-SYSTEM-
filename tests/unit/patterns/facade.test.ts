import { beforeEach, describe, expect, it } from "vitest";

import { resetContainer } from "@/lib/container";
import {
  getBookingWizardData,
  getDoctorBookingContext,
} from "@/lib/facades/booking-flow.facade";
import { localizeDepartmentName } from "@/lib/i18n/data";
import { getAvailability } from "@/lib/services/availability";
import { resetStore, getStore } from "@/lib/store";
import { addDaysKey, todayKey } from "@/lib/time";

const ARABIC = /[\u0600-\u06FF]/;

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("Facade — booking flow", () => {
  it("aggregates localized wizard data: services, doctors, links, and 14 days", async () => {
    const wizard = await getBookingWizardData("en");
    const store = getStore();

    expect(wizard.services).toHaveLength(store.services.length);
    for (const service of wizard.services) {
      expect(service.name).not.toMatch(ARABIC);
      expect(service.description).not.toMatch(ARABIC);
    }

    expect(wizard.doctors).toHaveLength(store.doctors.length);
    for (const doctor of wizard.doctors) {
      expect(doctor.name).not.toMatch(ARABIC);
      expect(doctor.title).not.toMatch(ARABIC);
      expect(doctor.bio).not.toMatch(ARABIC);
      expect(doctor.departmentName).not.toMatch(ARABIC);
      expect(doctor.departmentName.length).toBeGreaterThan(0);
      for (const language of doctor.languages) {
        expect(language).not.toMatch(ARABIC);
      }
    }
    expect(wizard.doctors.find((doctor) => doctor.id === "d1")?.departmentName).toBe(
      "Anxiety & Related Disorders",
    );

    expect(wizard.links).toHaveLength(store.doctorServices.length);
    expect(wizard.links).toEqual(
      expect.arrayContaining([{ doctorId: "d1", serviceId: "s1" }]),
    );

    const today = todayKey();
    expect(wizard.days).toHaveLength(14);
    expect(wizard.days[0]?.date).toBe(today);
    expect(wizard.days[13]?.date).toBe(addDaysKey(today, 13));
    for (const day of wizard.days) {
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(day.label.length).toBeGreaterThan(0);
      expect(day.label).not.toMatch(ARABIC);
      expect(day.short.length).toBeGreaterThan(0);
      expect(day.weekday.length).toBeGreaterThan(0);
      expect(day.weekday).not.toMatch(ARABIC);
    }
  });

  it("localizes wizard data in Arabic and Turkish and honors a custom day count", async () => {
    const arabic = await getBookingWizardData("ar", 7);
    expect(arabic.days).toHaveLength(7);
    expect(arabic.days[0]?.label).toMatch(ARABIC);
    expect(
      arabic.doctors.find((doctor) => doctor.id === "d1")?.departmentName,
    ).toBe(localizeDepartmentName("dep1", "ar"));
    expect(arabic.services.every((service) => ARABIC.test(service.name))).toBe(
      true,
    );

    const turkish = await getBookingWizardData("tr", 3);
    expect(turkish.days).toHaveLength(3);
    expect(turkish.days[0]?.label).not.toMatch(ARABIC);
    expect(
      turkish.doctors.find((doctor) => doctor.id === "d1")?.departmentName,
    ).toBe("Kaygı ve İlgili Bozukluklar");
    expect(turkish.services.every((service) => !ARABIC.test(service.name))).toBe(
      true,
    );
  });

  it("builds a localized public doctor booking context with availability", async () => {
    const context = await getDoctorBookingContext("d1", "en");
    expect(context).toBeDefined();
    if (!context) return;

    expect(context.id).toBe("d1");
    expect(context.name).toBe("Dr. Sarah Al-Otaibi");
    expect(context.title).toBe("Consultant Psychiatrist");
    expect(context.bio).not.toMatch(ARABIC);
    expect(context.departmentName).toBe("Anxiety & Related Disorders");
    expect(context.services).toHaveLength(3);
    for (const service of context.services) {
      expect(service.name).not.toMatch(ARABIC);
      expect(service.description).not.toMatch(ARABIC);
      expect(service.nextSlot === undefined || typeof service.nextSlot.startAt === "string").toBe(
        true,
      );
    }

    expect(context.primaryService?.id).toBe(context.services[0]?.id);
    expect(context.availability.length).toBeGreaterThan(0);
    const expectedDays = await getAvailability(
      "d1",
      context.primaryService!.id,
      todayKey(),
      10,
    );
    expect(context.availability.map((day) => day.date)).toEqual(
      expectedDays.map((day) => day.date),
    );
    for (const day of context.availability) {
      expect(day.label.length).toBeGreaterThan(0);
      expect(Array.isArray(day.slots)).toBe(true);
    }

    // Public context must not carry patient identifiers or visit reasons.
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("patient@demo.com");
    expect(serialized).not.toContain("0550000001");
    expect(serialized).not.toContain("ليان العتيبي");
    expect(serialized).not.toContain("أشعر بقلق متكرر");
    expect(context).not.toHaveProperty("patientName");
    expect(context).not.toHaveProperty("patientEmail");
    expect(context).not.toHaveProperty("patientPhone");
  });

  it("returns undefined for missing or deactivated doctors", async () => {
    await expect(getDoctorBookingContext("d-missing", "en")).resolves.toBeUndefined();

    const doctor = getStore().doctors.find((item) => item.id === "d2");
    expect(doctor).toBeDefined();
    doctor!.isActive = false;

    await expect(getDoctorBookingContext("d2", "en")).resolves.toBeUndefined();
  });

  it("returns empty availability when a doctor has no offered services", async () => {
    const store = getStore();
    store.doctorServices = store.doctorServices.filter(
      (link) => link.doctorId !== "d6",
    );

    const context = await getDoctorBookingContext("d6", "ar");
    expect(context).toBeDefined();
    expect(context?.services).toEqual([]);
    expect(context?.primaryService).toBeNull();
    expect(context?.availability).toEqual([]);
  });
});
