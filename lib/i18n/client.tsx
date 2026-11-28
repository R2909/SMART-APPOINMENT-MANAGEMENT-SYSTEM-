"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import { dirFor, type Locale } from "@/lib/i18n/config";
import { translate, translateError } from "@/lib/i18n/messages";

type I18nContextValue = {
  locale: Locale;
  dir: "rtl" | "ltr";
  t: (key: string, vars?: Record<string, string | number>) => string;
  tError: (code: string, fallback?: string) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir: dirFor(locale),
      t: (key, vars) => translate(locale, key, vars),
      tError: (code, fallback) => translateError(locale, code, fallback),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    return {
      locale: "ar",
      dir: "rtl",
      t: (key, vars) => translate("ar", key, vars),
      tError: (code, fallback) => translateError("ar", code, fallback),
    };
  }
  return context;
}
