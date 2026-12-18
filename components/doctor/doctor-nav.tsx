"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  CalendarRange,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";

import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/doctor", label: "لوحة اليوم", icon: LayoutDashboard },
  { href: "/doctor/appointments", label: "المواعيد", icon: CalendarDays },
  { href: "/doctor/schedule", label: "أوقات العمل", icon: CalendarRange },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/doctor") return pathname === "/doctor";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DoctorNav() {
  const pathname = usePathname() ?? "/doctor";
  const { t } = useI18n();

  return (
    <nav
      aria-label={t("مساحة الطبيب")}
      className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1"
    >
      {LINKS.map((link) => {
        const active = isActive(pathname, link.href);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {t(link.label)}
          </Link>
        );
      })}
    </nav>
  );
}
