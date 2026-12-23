import { beforeEach, describe, expect, it } from "vitest";

import { resetContainer } from "@/lib/container";
import type { SessionUser } from "@/lib/domain/types";
import { localizeDoctor } from "@/lib/i18n/data";
import { getDoctor } from "@/lib/services/catalog";
import {
  getDoctorProfile,
  updateDoctorProfile,
} from "@/lib/services/doctor-profile";
import { getDoctorPublicDetails } from "@/lib/services/queries";
import { resetStore } from "@/lib/store";

const doctorUser: SessionUser = {
  id: "u-doctor",
  name: "د. سارة العتيبي",
  email: "doctor@demo.com",
  role: "doctor",
  isGuest: false,
  doctorId: "d1",
};

const adminUser: SessionUser = {
  id: "u-admin",
  name: "أحمد المدير",
  email: "admin@demo.com",
  role: "admin",
  isGuest: false,
};

const patientUser: SessionUser = {
  id: "u-patient",
  name: "ليان العتيبي",
  email: "patient@demo.com",
  role: "patient",
  isGuest: false,
};

const validInput = {
  name: "د. سارة المحدثة",
  title: "استشارية الطب النفسي",
  phone: "0551234567",
  bio: "نبذة محدثة تظهر للمراجعين.",
  languages: ["العربية", "الإنجليزية"],
  sessionTypes: ["in_person", "online"] as ("in_person" | "online")[],
};

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("doctor profile read/write (#12 D8)", () => {
  it("returns the doctor profile and phone for a linked doctor", async () => {
    const profile = await getDoctorProfile(doctorUser);
    expect(profile?.doctor.id).toBe("d1");
    expect(profile?.phone).toBe("");
    expect(await getDoctorProfile(patientUser)).toBeUndefined();
    expect(await getDoctorProfile(adminUser)).toBeUndefined();
  });

  it("updates whitelisted fields and phone, and keeps role/active flags", async () => {
    const result = await updateDoctorProfile(doctorUser, validInput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.doctor.name).toBe("د. سارة المحدثة");
      expect(result.data.doctor.bio).toBe("نبذة محدثة تظهر للمراجعين.");
      expect(result.data.doctor.isActive).toBe(true);
      expect(result.data.doctor.departmentId).toBe("dep1");
      expect(result.data.phone).toBe("0551234567");
    }

    const stored = await getDoctor("d1");
    expect(stored?.name).toBe("د. سارة المحدثة");
    const profile = await getDoctorProfile(doctorUser);
    expect(profile?.phone).toBe("0551234567");
  });

  it("shows edited fields on the public page in en/tr instead of seed fixtures", async () => {
    const before = await getDoctorPublicDetails("d1", "en");
    expect(before?.name).toBe("Dr. Sarah Al-Otaibi");

    const updated = await updateDoctorProfile(doctorUser, validInput);
    expect(updated.ok).toBe(true);

    const afterEn = await getDoctorPublicDetails("d1", "en");
    expect(afterEn?.name).toBe("د. سارة المحدثة");
    expect(afterEn?.bio).toBe("نبذة محدثة تظهر للمراجعين.");

    const afterTr = await getDoctorPublicDetails("d1", "tr");
    expect(afterTr?.name).toBe("د. سارة المحدثة");
  });

  it("keeps fixture localization for unedited doctors", async () => {
    const doctor = await getDoctor("d2");
    expect(doctor).toBeDefined();
    expect(localizeDoctor(doctor!, "en").name).toBe("Dr. Arjun Mehta");
    expect(localizeDoctor(doctor!, "tr").name).not.toMatch(/[\u0600-\u06FF]/);
  });

  it("rejects non-doctors and unlinked doctor sessions", async () => {
    const asPatient = await updateDoctorProfile(patientUser, validInput);
    expect(asPatient.ok).toBe(false);
    if (!asPatient.ok) expect(asPatient.error.code).toBe("FORBIDDEN");

    const asAdmin = await updateDoctorProfile(adminUser, validInput);
    expect(asAdmin.ok).toBe(false);
    if (!asAdmin.ok) expect(asAdmin.error.code).toBe("FORBIDDEN");

    const unlinked = await updateDoctorProfile(
      { ...doctorUser, doctorId: undefined },
      validInput,
    );
    expect(unlinked.ok).toBe(false);
    if (!unlinked.ok) expect(unlinked.error.code).toBe("FORBIDDEN");
  });

  it("returns field errors for invalid phone, empty name, and empty selection", async () => {
    const badPhone = await updateDoctorProfile(doctorUser, {
      ...validInput,
      phone: "12345",
    });
    expect(badPhone.ok).toBe(false);
    if (!badPhone.ok) {
      expect(badPhone.error.code).toBe("INVALID_INPUT");
      expect(badPhone.error.fieldErrors?.phone).toBeTruthy();
    }

    const emptyName = await updateDoctorProfile(doctorUser, {
      ...validInput,
      name: " ",
    });
    expect(emptyName.ok).toBe(false);
    if (!emptyName.ok) {
      expect(emptyName.error.fieldErrors?.name).toBeTruthy();
    }

    const noLanguages = await updateDoctorProfile(doctorUser, {
      ...validInput,
      languages: [],
    });
    expect(noLanguages.ok).toBe(false);
    if (!noLanguages.ok) {
      expect(noLanguages.error.fieldErrors?.languages).toBeTruthy();
    }

    const noSessions = await updateDoctorProfile(doctorUser, {
      ...validInput,
      sessionTypes: [],
    });
    expect(noSessions.ok).toBe(false);
    if (!noSessions.ok) {
      expect(noSessions.error.fieldErrors?.sessionTypes).toBeTruthy();
    }

    // Nothing changed in the store after failed validations.
    const stored = await getDoctor("d1");
    expect(stored?.name).toBe("د. سارة العتيبي");
  });

  it("allows clearing the phone", async () => {
    await updateDoctorProfile(doctorUser, validInput);
    const cleared = await updateDoctorProfile(doctorUser, {
      ...validInput,
      phone: "",
    });
    expect(cleared.ok).toBe(true);
    const profile = await getDoctorProfile(doctorUser);
    expect(profile?.phone).toBe("");
  });
});
