"use client";

import Link from "next/link";
import { LogIn, LogOut, Menu, UserRound } from "lucide-react";

import { logoutAction, switchDemoRoleAction } from "@/app/_actions/auth";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import type { SessionUser } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { localizeDoctorName } from "@/lib/i18n/data";

export function MobileNav({
  links,
  user,
  isDev,
}: {
  links: { href: string; label: string }[];
  user: SessionUser | null;
  isDev: boolean;
}) {
  const { locale, t } = useI18n();
  const displayName =
    user?.role === "doctor" && user.doctorId
      ? localizeDoctorName(user.doctorId, locale)
      : user?.name;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className="lg:hidden"
          aria-label={t("فتح القائمة")}
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-80">
        <SheetHeader>
          <SheetTitle className="text-start">{t("القائمة")}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-border p-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {t("اللغة")}
          </span>
          <LanguageSwitcher />
        </div>
        <div className="mt-4 flex flex-col gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
            >
              {link.label}
            </Link>
          ))}
        </div>
        <Separator className="my-5" />
        {user ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-muted/60 p-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserRound className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {displayName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.isGuest ? t("دخول كضيف") : user.email}
                </p>
              </div>
            </div>
            <form action={logoutAction}>
              <Button variant="outline" className="w-full" type="submit">
                <LogOut className="size-4" />
                {t("تسجيل الخروج")}
              </Button>
            </form>
          </div>
        ) : (
          <div className="grid gap-2">
            <Button asChild>
              <Link href="/login">
                <LogIn className="size-4" />
                {t("تسجيل الدخول")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/register">{t("إنشاء حساب")}</Link>
            </Button>
          </div>
        )}
        {isDev ? (
          <div className="mt-5 rounded-xl border border-dashed border-border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              {t("مبدّل الأدوار (تطوير فقط)")}
            </p>
            <form action={switchDemoRoleAction} className="grid grid-cols-3 gap-2">
              {[
                ["patient", t("مريض")],
                ["doctor", t("طبيب")],
                ["admin", t("أدمن")],
              ].map(([role, label]) => (
                <button
                  key={role}
                  name="role"
                  value={role}
                  className="rounded-lg border border-border px-2 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                >
                  {label}
                </button>
              ))}
            </form>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
