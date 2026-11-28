import type { Metadata } from "next";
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

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const brand = locale === "ar" ? "سكينة" : "Sakina";
  const titles = {
    ar: "سكينة | حجز مواعيد الصحة النفسية",
    en: "Sakina | Mental Health Appointments",
    tr: "Sakina | Ruh Sağlığı Randevuları",
  } as const;
  const descriptions = {
    ar: "منصة هادئة وآمنة لحجز مواعيد الرعاية النفسية ومتابعتها، مع مساعد ذكي إرشادي.",
    en: "A calm, safe platform for booking and managing mental health appointments, with a guidance-only AI assistant.",
    tr: "Ruh sağlığı randevularını almak ve yönetmek için sakin, güvenli bir platform; yalnızca rehberlik eden bir yapay zekâ asistanı.",
  } as const;
  return {
    title: {
      default: titles[locale],
      template: `%s | ${brand}`,
    },
    description: descriptions[locale],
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
