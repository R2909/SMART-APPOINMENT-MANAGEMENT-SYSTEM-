"use client";

import Link from "next/link";
import { HeartPulse } from "lucide-react";

import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      aria-label={`${t("سكينة")} — ${t("الرئيسية")}`}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-transform group-hover:-rotate-3">
        <HeartPulse className="size-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-bold tracking-tight">{t("سكينة")}</span>
        <span className="mt-1 text-[10px] font-medium text-muted-foreground">
          {t("للصحة النفسية")}
        </span>
      </span>
    </Link>
  );
}
