import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Role, SessionUser } from "@/lib/domain/types";

interface ProfileRow {
  id: string;
  role: Role;
  display_name: string;
  phone: string | null;
  is_guest: boolean;
  doctors?: { id: string } | { id: string }[] | null;
}

function doctorIdFrom(profile: ProfileRow | null): string | undefined {
  if (!profile?.doctors) return undefined;
  if (Array.isArray(profile.doctors)) return profile.doctors[0]?.id;
  return profile.doctors.id;
}

/**
 * Reads the Supabase Auth user and its protected profile row.
 *
 * The role comes from `profiles.role`, never from user-editable metadata.
 */
export async function getSupabaseSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name, phone, is_guest, doctors(id)")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  const role: Role = profile?.role ?? "patient";
  const name =
    profile?.display_name ??
    (typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : (user.email ?? "مستخدم"));

  return {
    id: user.id,
    name,
    email: user.email ?? "",
    role,
    isGuest: profile?.is_guest ?? false,
    ...(profile?.phone ? { phone: profile.phone } : {}),
    ...(role === "doctor" && doctorIdFrom(profile)
      ? { doctorId: doctorIdFrom(profile) }
      : {}),
  };
}

export type SupabaseAuthFailure = {
  ok: false;
  code: string;
  message: string;
};

export async function signUpWithPassword(input: {
  name: string;
  email: string;
  password: string;
}): Promise<
  | { ok: true; requiresConfirmation: boolean }
  | SupabaseAuthFailure
> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: { display_name: input.name.trim() },
    },
  });

  if (error) {
    return {
      ok: false,
      code: error.code ?? "SIGNUP_FAILED",
      message:
        error.message === "User already registered"
          ? "هذا البريد مسجّل مسبقًا. جرّب تسجيل الدخول."
          : "تعذّر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.",
    };
  }

  return { ok: true, requiresConfirmation: !data.session };
}

export async function signInWithPassword(input: {
  email: string;
  password: string;
}): Promise<{ ok: true } | SupabaseAuthFailure> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });

  if (error) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    };
  }
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}

/**
 * Sends the Supabase recovery email. Always resolves without throwing so the
 * caller can return a neutral response (no account enumeration). Delivery
 * depends on the SMTP/provider decision (D6); a provider failure is logged
 * server-side only.
 */
export async function sendPasswordResetEmail(
  email: string,
  redirectTo: string,
): Promise<{ sent: boolean }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo },
    );
    if (error) {
      console.error("[auth] resetPasswordForEmail failed:", error.message);
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    console.error(
      "[auth] resetPasswordForEmail threw:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { sent: false };
  }
}

/** Sets a new password for the recovery-session user (Supabase mode). */
export async function updateSupabasePassword(
  password: string,
): Promise<{ ok: true } | SupabaseAuthFailure> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      return {
        ok: false,
        code: "TOKEN_INVALID",
        message: "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      code: "TOKEN_INVALID",
      message: "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.",
    };
  }
}
