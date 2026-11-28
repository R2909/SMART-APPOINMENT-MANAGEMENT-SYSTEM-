import "server-only";

import { cookies, headers } from "next/headers";

import {
  LOCALE_COOKIE,
  dirFor,
  isLocale,
  localeFromAcceptLanguage,
  type Locale,
} from "@/lib/i18n/config";
import { translate, translateError } from "@/lib/i18n/messages";

export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(LOCALE_COOKIE)?.value;
  if (isLocale(cookieValue)) return cookieValue;

  const headerStore = await headers();
  return localeFromAcceptLanguage(headerStore.get("accept-language"));
}

export async function getI18n() {
  const locale = await getLocale();
  return {
    locale,
    dir: dirFor(locale),
    t: (key: string, vars?: Record<string, string | number>) =>
      translate(locale, key, vars),
    tError: (code: string, fallback?: string) =>
      translateError(locale, code, fallback),
  };
}
