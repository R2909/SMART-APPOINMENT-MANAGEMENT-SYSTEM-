"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Role } from "@/lib/domain/types";
import { isSupabaseMode } from "@/lib/config/env";
import {
  clearSessionCookie,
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
  signInWithPassword,
  signUpWithPassword,
} from "@/lib/auth/supabase-auth";
import { registerSchema } from "@/lib/validation/schemas";

export type AuthFormState = {
  error?: string;
  errorCode?: string;
  fieldErrors?: Record<string, string>;
};

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const name = String(formData.get("name") ?? "");
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (isSupabaseMode) {
    const parsed = registerSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return {
        error: "راجع الحقول المطلوبة.",
        errorCode: "INVALID_INPUT",
        fieldErrors,
      };
    }
    const result = await signUpWithPassword(parsed.data);
    if (!result.ok) {
      return { error: result.message, errorCode: result.code };
    }
    if (result.requiresConfirmation) {
      return {
        error:
          "تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.",
        errorCode: "EMAIL_CONFIRMATION_REQUIRED",
      };
    }
    redirect("/appointments");
  }

  const result = await registerUser({ name, email, password });
  if (!result.ok) {
    return {
      error: result.message,
      errorCode: result.code,
      fieldErrors: result.fields,
    };
  }
  await setSessionCookie(result.user);
  redirect("/appointments");
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (isSupabaseMode) {
    const result = await signInWithPassword({ email, password });
    if (!result.ok) {
      return { error: result.message, errorCode: result.code };
    }
    redirect("/appointments");
  }

  const result = await loginUser(email, password);
  if (!result.ok) {
    return { error: result.message, errorCode: result.code };
  }
  await setSessionCookie(result.user);
  redirect("/appointments");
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
