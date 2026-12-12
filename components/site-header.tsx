import Link from "next/link";
import { LogIn, LogOut, Sparkles } from "lucide-react";

import { logoutAction, switchDemoRoleAction } from "@/app/_actions/auth";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/mobile-nav";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { isSupabaseMode } from "@/lib/config/env";
import { localizeDoctorName } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";

function linksForRole(role: string | undefined, t: (key: string) => string) {
  const base = [
    { href: "/doctors", label: t("الأطباء") },
    { href: "/assistant", label: t("المساعد الذكي") },
  ];
  if (role === "doctor") {
    return [...base, { href: "/doctor", label: t("لوحة الطبيب") }];
  }
  if (role === "admin") {
    return [...base, { href: "/admin", label: t("لوحة الإدارة") }];
  }
  return [
    ...base,
    { href: "/appointments", label: t("مواعيدي") },
    { href: "/account", label: t("حسابي") },
  ];
}

export async function SiteHeader() {
  const user = await getSession();
  const isDev =
    process.env.NODE_ENV === "development" && !isSupabaseMode;
  const { locale, t } = await getI18n();
  const links = linksForRole(user?.role, t);
  const displayName =
    user?.role === "doctor" && user.doctorId
      ? localizeDoctorName(user.doctorId, locale)
      : user?.name;

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav
          className="hidden items-center gap-1 lg:flex"
          aria-label={t("الرئيسية")}
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden lg:block">
            <LanguageSwitcher compact />
          </div>
          {user ? (
            <>
              <div className="hidden items-center gap-2 lg:flex">
                <span className="text-sm font-medium">
                  {user.isGuest ? t("زائر") : displayName}
                </span>
                <form action={logoutAction}>
                  <Button variant="ghost" size="sm" type="submit">
                    <LogOut className="size-4" />
                    {t("خروج")}
                  </Button>
                </form>
              </div>
              {isDev ? (
                <form
                  action={switchDemoRoleAction}
                  className="hidden items-center gap-1 rounded-lg border border-dashed border-border p-0.5 lg:flex"
                  aria-label={t("مبدّل الأدوار (تطوير فقط)")}
                >
                  {[
                    ["patient", t("مريض")],
                    ["doctor", t("طبيب")],
                    ["admin", t("أدمن")],
                  ].map(([role, label]) => (
                    <button
                      key={role}
                      name="role"
                      value={role}
                      className="rounded-md px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {label}
                    </button>
                  ))}
                </form>
              ) : null}
            </>
          ) : (
            <div className="hidden items-center gap-1.5 lg:flex">
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">
                  <LogIn className="size-4" />
                  {t("دخول")}
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">
                  <Sparkles className="size-4" />
                  {t("احجز موعدًا")}
                </Link>
              </Button>
            </div>
          )}
          {user ? (
            <Button
              asChild
              className="hidden whitespace-nowrap lg:inline-flex"
              variant="outline"
              size="sm"
            >
              <Link href="/book">{t("احجز موعدًا")}</Link>
            </Button>
          ) : null}
          <MobileNav links={links} user={user} isDev={isDev} />
        </div>
      </div>
    </header>
  );
}
