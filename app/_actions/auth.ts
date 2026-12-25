"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Role } from "@/lib/domain/types";
import { env, isSupabaseMode } from "@/lib/config/env";
import {
  checkLoginRateLimit,
  checkRateLimitByKey,
  clearLoginFailures,
  clearRateLimitByKey,
  getRequestIp,
  recordFailureByKey,
  recordLoginFailure,
  resetConfirmRateLimitKey,
} from "@/lib/auth/rate-limit";
import {
  consumePasswordResetToken,
  createPasswordResetToken,
} from "@/lib/auth/reset";
import {
  clearSessionCookie,
  getSession,
  setSessionCookie,
} from "@/lib/auth/session";
import {
  createGuestUser,
  findDemoUserByRole,
  loginUser,
  registerUser,
  toSessionUser,
} from "@/lib/auth/store";
import {
  sendPasswordResetEmail,
  signInWithPassword,
  signUpWithPassword,
  updateSupabasePassword,
} from "@/lib/auth/supabase-auth";
import { getRepositories } from "@/lib/container";
import {
  confirmPasswordResetSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
} from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

export type AuthFormState = {
  error?: string;
  errorCode?: string;
  fieldErrors?: Record<string, string>;
  /** Arabic source key for a non-error confirmation panel (translated by t()). */
  success?: string;
  /** Dev-only direct reset link (static mode, never in production). */
  devResetUrl?: string;
  /** Seconds to wait after RATE_LIMITED (mirrors Retry-After). */
  retryAfterSeconds?: number;
};

const EMAIL_CONFIRMATION_MESSAGE =
  "تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.";
const RESET_NEUTRAL_MESSAGE =
  "إذا كان البريد مسجلًا لدينا فسيصلك رابط لإعادة تعيين كلمة المرور.";
const RESET_SUCCESS_MESSAGE =
  "تم تعيين كلمة المرور. يمكنك تسجيل الدخول الآن.";
const RATE_LIMITED_MESSAGE =
  "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.";
const TOKEN_INVALID_MESSAGE =
  "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.";

function formValue(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function rateLimitedState(retryAfterSeconds?: number): AuthFormState {
  return {
    error: RATE_LIMITED_MESSAGE,
    errorCode: "RATE_LIMITED",
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  };
}

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const name = formValue(formData, "name");
  const email = formValue(formData, "email");
  const password = formValue(formData, "password");

  // One schema for both modes (#15): the static path must not diverge from
  // Supabase validation.
  const parsed = parseAction(registerSchema, { name, email, password });
  if (!parsed.ok) {
    return {
      error: parsed.result.error.message,
      errorCode: "INVALID_INPUT",
      fieldErrors: parsed.result.error.fieldErrors,
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const ip = await getRequestIp();
  const limit = await checkLoginRateLimit(normalizedEmail, ip);
  if (limit.limited) {
    return rateLimitedState(limit.retryAfterSeconds);
  }

  if (isSupabaseMode) {
    const result = await signUpWithPassword(parsed.data);
    if (!result.ok) {
      await recordLoginFailure(normalizedEmail, ip);
      return { error: result.message, errorCode: result.code };
    }
    await clearLoginFailures(normalizedEmail, ip);
    if (result.requiresConfirmation) {
      return { success: EMAIL_CONFIRMATION_MESSAGE };
    }
    redirect("/appointments");
  }

  const result = await registerUser(parsed.data);
  if (!result.ok) {
    await recordLoginFailure(normalizedEmail, ip);
    return {
      error: result.message,
      errorCode: result.code,
      fieldErrors: result.fields,
    };
  }
  await clearLoginFailures(normalizedEmail, ip);
  await setSessionCookie(result.user);
  redirect("/appointments");
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = formValue(formData, "email");
  const password = formValue(formData, "password");

  const parsed = parseAction(loginSchema, { email, password });
  if (!parsed.ok) {
    return {
      error: parsed.result.error.message,
      errorCode: "INVALID_INPUT",
      fieldErrors: parsed.result.error.fieldErrors,
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const ip = await getRequestIp();
  const limit = await checkLoginRateLimit(normalizedEmail, ip);
  if (limit.limited) {
    return rateLimitedState(limit.retryAfterSeconds);
  }

  if (isSupabaseMode) {
    const result = await signInWithPassword({
      email: normalizedEmail,
      password: parsed.data.password,
    });
    if (!result.ok) {
      await recordLoginFailure(normalizedEmail, ip);
      return { error: result.message, errorCode: result.code };
    }
    await clearLoginFailures(normalizedEmail, ip);
    redirect("/appointments");
  }

  const result = await loginUser(normalizedEmail, parsed.data.password);
  if (!result.ok) {
    await recordLoginFailure(normalizedEmail, ip);
    return { error: result.message, errorCode: result.code };
  }
  await clearLoginFailures(normalizedEmail, ip);
  await setSessionCookie(result.user);
  redirect("/appointments");
}

/**
 * Requests a password reset. Always answers with the same neutral message so
 * the endpoint cannot be used to enumerate registered emails.
 */
export async function requestPasswordResetAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = formValue(formData, "email");
  const parsed = parseAction(requestPasswordResetSchema, { email });
  if (!parsed.ok) {
    return {
      error: parsed.result.error.message,
      errorCode: "INVALID_INPUT",
      fieldErrors: parsed.result.error.fieldErrors,
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const ip = await getRequestIp();
  const limit = await checkLoginRateLimit(normalizedEmail, ip);
  if (limit.limited) {
    return rateLimitedState(limit.retryAfterSeconds);
  }
  // #47: password-reset requests consume the same budget so they cannot be
  // used to spray reset emails indefinitely.
  await recordLoginFailure(normalizedEmail, ip);

  if (isSupabaseMode) {
    const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
    const redirectTo = `${appUrl}/auth/callback?next=${encodeURIComponent(
      "/login/reset/confirm",
    )}`;
    await sendPasswordResetEmail(normalizedEmail, redirectTo);
    return { success: RESET_NEUTRAL_MESSAGE };
  }

  const token = await createPasswordResetToken(normalizedEmail);
  return {
    success: RESET_NEUTRAL_MESSAGE,
    ...(token && process.env.NODE_ENV !== "production"
      ? { devResetUrl: `/login/reset/confirm?token=${token}` }
      : {}),
  };
}

export async function confirmPasswordResetAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const token = formValue(formData, "token");
  const password = formValue(formData, "password");
  const confirmPassword = formValue(formData, "confirmPassword");

  const parsed = parseAction(confirmPasswordResetSchema, {
    token,
    password,
    confirmPassword,
  });
  if (!parsed.ok) {
    return {
      error: parsed.result.error.message,
      errorCode: "INVALID_INPUT",
      fieldErrors: parsed.result.error.fieldErrors,
    };
  }

  // Throttle confirm attempts per token (bounded token guessing).
  const tokenKey = resetConfirmRateLimitKey(
    parsed.data.token ?? `ip:${await getRequestIp()}`,
  );
  const confirmLimit = await checkRateLimitByKey(tokenKey);
  if (confirmLimit.limited) {
    return rateLimitedState(confirmLimit.retryAfterSeconds);
  }

  if (isSupabaseMode) {
    const result = await updateSupabasePassword(parsed.data.password);
    if (!result.ok) {
      await recordFailureByKey(tokenKey);
      return { error: result.message, errorCode: result.code };
    }
    await clearRateLimitByKey(tokenKey);
    return { success: RESET_SUCCESS_MESSAGE };
  }

  if (!parsed.data.token) {
    await recordFailureByKey(tokenKey);
    return { error: TOKEN_INVALID_MESSAGE, errorCode: "TOKEN_INVALID" };
  }
  const consumed = await consumePasswordResetToken(
    parsed.data.token,
    parsed.data.password,
  );
  if (!consumed.ok) {
    await recordFailureByKey(tokenKey);
    return { error: TOKEN_INVALID_MESSAGE, errorCode: "TOKEN_INVALID" };
  }
  await clearRateLimitByKey(tokenKey);
  return { success: RESET_SUCCESS_MESSAGE };
}

/**
 * Sign-out-all. Static mode bumps `users.session_version`, which invalidates
 * every previously issued JWT. Supabase mode signs out the current session
 * only — Supabase JWTs stay valid until expiry (documented limitation).
 */
export async function signOutAllAction(): Promise<void> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!isSupabaseMode) {
    await getRepositories().users.setSessionVersion(
      user.id,
      (user.sessionVersion ?? 0) + 1,
    );
  }
  await clearSessionCookie();
  redirect("/login");
}

export async function guestLoginAction(): Promise<void> {
  if (isSupabaseMode) {
    // Guest booking is a static-demo feature; Supabase requires an account.
    redirect("/register");
  }
  await setSessionCookie(createGuestUser());
  redirect("/book");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/");
}

export async function switchDemoRoleAction(formData: FormData): Promise<void> {
  if (isSupabaseMode || process.env.NODE_ENV !== "development") {
    redirect("/");
  }
  const role = String(formData.get("role") ?? "") as Role;
  if (!["patient", "doctor", "admin"].includes(role)) {
    redirect("/");
  }
  const user = await findDemoUserByRole(role);
  if (!user) redirect("/");
  await setSessionCookie(toSessionUser(user));
  revalidatePath("/", "layout");
  redirect(role === "admin" ? "/admin" : role === "doctor" ? "/doctor" : "/");
}
