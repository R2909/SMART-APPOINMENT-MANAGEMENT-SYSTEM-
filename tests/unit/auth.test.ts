import { beforeEach, describe, expect, it } from "vitest";

import {
  createGuestUser,
  loginUser,
  registerUser,
} from "@/lib/auth/store";
import { resetStore } from "@/lib/store";

beforeEach(() => {
  resetStore();
});

describe("demo auth store", () => {
  it("logs in the seeded demo accounts", async () => {
    const patient = await loginUser("patient@demo.com", "patient123");
    expect(patient.ok).toBe(true);
    if (patient.ok) expect(patient.user.role).toBe("patient");

    const doctor = await loginUser("doctor@demo.com", "doctor123");
    expect(doctor.ok).toBe(true);
    if (doctor.ok) expect(doctor.user.doctorId).toBe("d1");

    const admin = await loginUser("admin@demo.com", "admin123");
    expect(admin.ok).toBe(true);
    if (admin.ok) expect(admin.user.role).toBe("admin");
  });

  it("rejects invalid credentials", async () => {
    const result = await loginUser("patient@demo.com", "wrong-password");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("INVALID_CREDENTIALS");
  });

  it("registers a patient immediately and rejects a duplicate email", async () => {
    const first = await registerUser({
      name: "مستخدم جديد",
      email: "new@example.com",
      password: "secret123",
    });
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.user.role).toBe("patient");
      expect(first.user.isGuest).toBe(false);
    }

    const duplicate = await registerUser({
      name: "مستخدم آخر",
      email: "new@example.com",
      password: "secret123",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("DUPLICATE_EMAIL");
  });

  it("creates a guest session with a guest id", () => {
    const guest = createGuestUser();
    expect(guest.isGuest).toBe(true);
    expect(guest.role).toBe("patient");
    expect(guest.id.startsWith("guest-")).toBe(true);
  });
});
