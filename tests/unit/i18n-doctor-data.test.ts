import { describe, expect, it } from "vitest";

import { listDoctors } from "@/lib/services/catalog";
import {
  getDoctorPublicDetails,
  getDoctorsWithNextSlot,
} from "@/lib/services/queries";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeDoctorName,
  localizeService,
} from "@/lib/i18n/data";
import { translate } from "@/lib/i18n/messages";

const ARABIC = /[\u0600-\u06FF]/;

describe("doctor data localization", () => {
  it("keeps Arabic data in the Arabic locale", async () => {
    const doctor = (await listDoctors()).find((item) => item.id === "d1");
    expect(doctor).toBeDefined();
    const localized = localizeDoctor(doctor!, "ar");
    expect(localized.name).toMatch(ARABIC);
    expect(localized.title).toMatch(ARABIC);
  });

  it("returns English names, titles, bios, and languages for every doctor", async () => {
    for (const doctor of await listDoctors()) {
      const localized = localizeDoctor(doctor, "en");
      expect(localized.name).not.toMatch(ARABIC);
      expect(localized.title).not.toMatch(ARABIC);
      expect(localized.bio).not.toMatch(ARABIC);
      for (const language of localized.languages) {
        expect(language).not.toMatch(ARABIC);
      }
      expect(localized.name).toMatch(/^Dr\. /);
      expect(localizeDepartmentName(doctor.departmentId, "en")).not.toMatch(
        ARABIC,
      );
    }
  });

  it("returns Turkish names, titles, bios, and languages for every doctor", async () => {
    for (const doctor of await listDoctors()) {
      const localized = localizeDoctor(doctor, "tr");
      expect(localized.name).not.toMatch(ARABIC);
      expect(localized.title).not.toMatch(ARABIC);
      expect(localized.bio).not.toMatch(ARABIC);
      for (const language of localized.languages) {
        expect(language).not.toMatch(ARABIC);
      }
      expect(localized.name).toMatch(/^Dr\. /);
      expect(localizeDepartmentName(doctor.departmentId, "tr")).not.toMatch(
        ARABIC,
      );
    }
  });

  it("localizes the doctor catalog used by cards and next-slot labels", async () => {
    for (const doctor of await getDoctorsWithNextSlot("en")) {
      expect(doctor.name).not.toMatch(ARABIC);
      expect(doctor.title).not.toMatch(ARABIC);
      expect(doctor.bio).not.toMatch(ARABIC);
      expect(doctor.departmentName).not.toMatch(ARABIC);
      for (const language of doctor.languages) {
        expect(language).not.toMatch(ARABIC);
      }
    }
  });

  it("localizes the doctor profile and its services", async () => {
    const doctor = await getDoctorPublicDetails("d1", "tr");
    expect(doctor).not.toBeNull();
    expect(doctor!.name).not.toMatch(ARABIC);
    expect(doctor!.title).not.toMatch(ARABIC);
    expect(doctor!.bio).not.toMatch(ARABIC);
    expect(doctor!.departmentName).not.toMatch(ARABIC);
    for (const service of doctor!.services) {
      expect(service.name).not.toMatch(ARABIC);
      expect(service.description).not.toMatch(ARABIC);
      expect(localizeService(service, "tr").name).not.toMatch(ARABIC);
    }
  });

  it("uses a stable name for the same doctor across all surfaces", async () => {
    const expected = "Dr. Sarah Al-Otaibi";
    expect(localizeDoctorName("d1", "en")).toBe(expected);
    expect(localizeDoctorName("d1", "tr")).toBe(expected);
    expect((await getDoctorsWithNextSlot("en"))[0].name).toBe(expected);
    expect((await getDoctorPublicDetails("d1", "tr"))!.name).toBe(expected);
  });

  it("translates interface strings", () => {
    expect(translate("en", "مواعيدي")).toBe("My Appointments");
    expect(translate("tr", "مواعيدي")).toBe("Randevularım");
    expect(translate("ar", "مواعيدي")).toBe("مواعيدي");
  });
});
