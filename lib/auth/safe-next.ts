import "server-only";

import { env } from "@/lib/config/env";

export const DEFAULT_CALLBACK_NEXT = "/login/reset/confirm";

const FORBIDDEN_CHARS = /[\u0000-\u001f\u007f\\]/;

/** Resolves a safe absolute base URL from env; falls back to localhost. */
export function safeBaseUrl(candidate?: string): string {
  const raw = candidate ?? env.NEXT_PUBLIC_APP_URL;
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    // fall through to localhost default
  }
  return "http://localhost:3000";
}

/**
 * Validates the `next` query parameter for auth redirects (#50).
 *
 * Rejects protocol-relative URLs, backslashes, ASCII control characters
 * (WHATWG URL strips TAB/LF/CR, turning "/\t/evil.com" into "//evil.com") and
 * anything resolving to a different origin than `baseUrl`.
 */
export function safeNext(value: string | null, baseUrl?: string): string {
  if (!value || FORBIDDEN_CHARS.test(value)) return DEFAULT_CALLBACK_NEXT;
  if (!value.startsWith("/") || value.startsWith("//")) {
    return DEFAULT_CALLBACK_NEXT;
  }
  try {
    const base = safeBaseUrl(baseUrl);
    const target = new URL(value, base);
    if (target.origin !== base) return DEFAULT_CALLBACK_NEXT;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return DEFAULT_CALLBACK_NEXT;
  }
}
