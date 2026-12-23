import "server-only";

import type { Role, SessionUser, UserAccount } from "@/lib/domain/types";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { newId } from "@/lib/domain/ids";
import { getRepositories } from "@/lib/container";

export function toSessionUser(user: UserAccount): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isGuest: user.isGuest,
    doctorId: user.doctorId,
    ...(user.phone ? { phone: user.phone } : {}),
    sessionVersion: user.sessionVersion ?? 0,
  };
}

export async function findUserByEmail(
  email: string,
): Promise<UserAccount | undefined> {
  return getRepositories().users.findByEmail(email);
}

export async function findUserById(
  userId: string,
): Promise<UserAccount | undefined> {
  return getRepositories().users.findById(userId);
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<
  | { ok: true; user: SessionUser }
  | {
      ok: false;
      code: string;
      message: string;
      fields?: Record<string, string>;
    }
> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const fieldErrors: Record<string, string> = {};

  if (name.length < 2) fieldErrors.name = "الاسم قصير جدًا.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = "أدخل بريدًا إلكترونيًا صالحًا.";
  }
  if (password.length < 6) {
    fieldErrors.password = "كلمة المرور يجب أن تكون 6 أحرف على الأقل.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "راجع الحقول المطلوبة.",
      fields: fieldErrors,
    };
  }
  if (await findUserByEmail(email)) {
    return {
      ok: false,
      code: "DUPLICATE_EMAIL",
      message: "هذا البريد مسجّل مسبقًا. جرّب تسجيل الدخول.",
      fields: { email: "البريد مستخدم بالفعل." },
    };
  }

  const user: UserAccount = {
    id: newId("u"),
    name,
    email,
    passwordHash: hashPassword(password),
    role: "patient",
    isGuest: false,
    disabled: false,
    sessionVersion: 0,
    createdAt: new Date().toISOString(),
  };
  const created = await getRepositories().users.create(user);
  return { ok: true, user: toSessionUser(created) };
}

export async function loginUser(
  email: string,
  password: string,
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; code: string; message: string }
> {
  const user = await findUserByEmail(email);
  // Disabled accounts return the same generic error to avoid enumeration.
  if (
    !user ||
    user.disabled ||
    !verifyPassword(password, user.passwordHash)
  ) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    };
  }
  return { ok: true, user: toSessionUser(user) };
}

export function createGuestUser(): SessionUser {
  return {
    id: newId("guest"),
    name: "زائر",
    email: "",
    role: "patient",
    isGuest: true,
  };
}

export async function findDemoUserByRole(
  role: Role,
): Promise<UserAccount | undefined> {
  return getRepositories().users.findDemoByRole(role);
}
