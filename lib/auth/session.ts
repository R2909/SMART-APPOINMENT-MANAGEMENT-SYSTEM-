import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

import { AppError } from "@/lib/domain/errors";
import type { Role, SessionUser } from "@/lib/domain/types";
import { isSupabaseMode } from "@/lib/config/env";
import {
  getSupabaseSessionUser,
  signOutSupabase,
} from "@/lib/auth/supabase-auth";

export const SESSION_COOKIE_NAME = "sa_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * Development fallback so the demo runs without configuration.
 * In production a real `AUTH_SECRET` is required.
 */
const DEV_FALLBACK_SECRET =
  "smart-appointments-development-only-secret-key-please-change";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ??
    process.env.SESSION_SECRET ??
    (process.env.NODE_ENV !== "production" ? DEV_FALLBACK_SECRET : undefined);

  if (!secret) {
    throw new AppError(
      "UNAVAILABLE",
      "إعداد الجلسة غير مكتمل على الخادم (AUTH_SECRET مفقود).",
    );
  }

  return new TextEncoder().encode(secret);
}

const VALID_ROLES: Role[] = ["patient", "doctor", "admin"];

function isRole(value: unknown): value is Role {
  return typeof value === "string" && VALID_ROLES.includes(value as Role);
}

function payloadToSession(payload: Record<string, unknown>): SessionUser | null {
  const id = typeof payload.sub === "string" ? payload.sub : null;
  const name = typeof payload.name === "string" ? payload.name : null;
  const email = typeof payload.email === "string" ? payload.email : "";
  const role = payload.role;
  const isGuest = payload.isGuest === true;
  const doctorId =
    typeof payload.doctorId === "string" ? payload.doctorId : undefined;

  if (!id || !name || !isRole(role)) return null;

  return {
    id,
    name,
    email,
    role,
    isGuest,
    ...(doctorId ? { doctorId } : {}),
  };
}

/** Reads and verifies the session cookie. Returns `null` when absent/invalid. */
export async function getSession(): Promise<SessionUser | null> {
  // Production mode: the source of truth is Supabase Auth + profiles.role.
  if (isSupabaseMode) {
    return getSupabaseSessionUser();
  }

  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    return null;
  }
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    return payloadToSession(payload as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    throw new AppError("UNAUTHENTICATED");
  }
  return session;
}

export async function requireRole(
  roles: Role | Role[],
): Promise<SessionUser> {
  const session = await requireUser();
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!allowed.includes(session.role)) {
    throw new AppError("FORBIDDEN");
  }
  return session;
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  // Supabase Auth writes its own httpOnly cookies; the demo JWT is static-only.
  if (isSupabaseMode) return;

  const token = await new SignJWT({
    name: user.name,
    email: user.email,
    role: user.role,
    isGuest: user.isGuest,
    ...(user.doctorId ? { doctorId: user.doctorId } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());

  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  if (isSupabaseMode) {
    await signOutSupabase();
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
