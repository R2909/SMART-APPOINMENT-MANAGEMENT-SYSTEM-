import type { Metadata } from "next";

import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

export const SITE_NAME = "Sakina";

export const SITE_TITLES: Record<Locale, string> = {
  ar: "سكينة | حجز مواعيد الصحة النفسية",
  en: "Sakina | Mental Health Appointments",
  tr: "Sakina | Ruh Sağlığı Randevuları",
};

export const SITE_DESCRIPTIONS: Record<Locale, string> = {
  ar: "منصة هادئة وآمنة لحجز مواعيد الرعاية النفسية ومتابعتها، مع مساعد ذكي إرشادي.",
  en: "A calm, safe platform for booking and managing mental health appointments, with a guidance-only AI assistant.",
  tr: "Ruh sağlığı randevularını almak ve yönetmek için sakin, güvenli bir platform; yalnızca rehberlik eden bir yapay zekâ asistanı.",
};

export const SITE_KEYWORDS: Record<Locale, string[]> = {
  ar: [
    "سكينة",
    "الصحة النفسية",
    "حجز موعد",
    "استشارة نفسية",
    "علاج نفسي",
    "طب نفسي",
    "جلسات عن بعد",
  ],
  en: [
    "Sakina",
    "mental health",
    "appointment booking",
    "psychiatry",
    "therapy",
    "counselling",
    "online sessions",
  ],
  tr: [
    "Sakina",
    "ruh sağlığı",
    "randevu",
    "psikiyatri",
    "terapi",
    "danışmanlık",
    "çevrimiçi seans",
  ],
};

const OG_LOCALES: Record<Locale, string> = {
  ar: "ar_SA",
  en: "en_US",
  tr: "tr_TR",
};

export const DEFAULT_OG_IMAGE = "/images/hero.jpg";
const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 800;

const FALLBACK_SITE_URL = "http://localhost:3000";

/** Canonical site origin from `NEXT_PUBLIC_APP_URL`, without a trailing slash. */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const url = configured ? configured : FALLBACK_SITE_URL;
  return url.replace(/\/+$/, "");
}

/** Resolves a root-relative path against the canonical site origin. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getSiteUrl()}${normalized}`;
}

export function buildPageMetadata({
  title,
  description,
  path,
  noindex = false,
  locale = DEFAULT_LOCALE,
}: {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  locale?: Locale;
}): Metadata {
  const canonicalPath = path.startsWith("/") ? path : `/${path}`;
  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      locale: OG_LOCALES[locale],
      type: "website",
      images: [
        {
          url: DEFAULT_OG_IMAGE,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [DEFAULT_OG_IMAGE],
    },
    robots: noindex
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}
