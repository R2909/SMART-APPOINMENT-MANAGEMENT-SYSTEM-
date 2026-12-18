import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n/client";
import { dirFor } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import {
  buildPageMetadata,
  getSiteUrl,
  SITE_DESCRIPTIONS,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLES,
} from "@/lib/seo";

import "./globals.css";

// Self-hosted IBM Plex fonts keep `next build` reproducible without network
// access. Files live in `app/fonts/` and are licensed under the SIL OFL.
const arabic = localFont({
  src: [
    { path: "./fonts/IBMPlexSansArabic-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/IBMPlexSansArabic-Medium.ttf", weight: "500", style: "normal" },
    { path: "./fonts/IBMPlexSansArabic-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "./fonts/IBMPlexSansArabic-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-arabic",
  display: "swap",
});

const latin = localFont({
  src: [
    { path: "./fonts/IBMPlexSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/IBMPlexSans-Medium.ttf", weight: "500", style: "normal" },
    { path: "./fonts/IBMPlexSans-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "./fonts/IBMPlexSans-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-latin",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0f766e",
  colorScheme: "light dark",
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const brand = locale === "ar" ? "سكينة" : "Sakina";
  const base = buildPageMetadata({
    title: SITE_TITLES[locale],
    description: SITE_DESCRIPTIONS[locale],
    path: "/",
    locale,
  });
  return {
    metadataBase: new URL(getSiteUrl()),
    applicationName: SITE_NAME,
    title: {
      default: SITE_TITLES[locale],
      template: `%s | ${brand}`,
    },
    description: SITE_DESCRIPTIONS[locale],
    keywords: SITE_KEYWORDS[locale],
    icons: { icon: "/icon.svg" },
    openGraph: base.openGraph,
    twitter: base.twitter,
    robots: base.robots,
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getLocale();
  const dir = dirFor(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${arabic.variable} ${latin.variable}`}
    >
      <body className="min-h-svh bg-background text-foreground antialiased">
        <I18nProvider locale={locale}>
          <DirectionProvider direction={dir}>
            <TooltipProvider delayDuration={200}>
              <div className="flex min-h-svh flex-col">
                <SiteHeader />
                <main className="flex-1">{children}</main>
                <SiteFooter />
              </div>
              <Toaster />
            </TooltipProvider>
          </DirectionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
