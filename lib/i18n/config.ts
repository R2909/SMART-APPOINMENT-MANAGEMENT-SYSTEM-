export const LOCALES = ["ar", "en", "tr"] as const;
export type Locale = (typeof LOCALES)[number];

/** Arabic RTL is the default when no explicit supported locale is present. */
export const DEFAULT_LOCALE: Locale = "ar";
export const LOCALE_COOKIE = "sa_locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && LOCALES.includes(value as Locale);
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  const base = value.toLowerCase().split("-")[0];
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

/**
 * Picks the first supported language from an Accept-Language header.
 * Any unsupported or missing system language falls back to Arabic (RTL).
 */
export function localeFromAcceptLanguage(
  header: string | null | undefined,
): Locale {
  if (!header) return DEFAULT_LOCALE;
  const tags = header
    .split(",")
    .map((part) => part.trim().split(";")[0]?.toLowerCase())
    .filter(Boolean);
  for (const tag of tags) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function localeLabel(locale: Locale): string {
  if (locale === "ar") return "العربية";
  if (locale === "tr") return "Türkçe";
  return "English";
}
