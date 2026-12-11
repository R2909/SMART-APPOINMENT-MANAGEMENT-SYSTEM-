import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, UserRound } from "lucide-react";

import { guestLoginAction } from "@/app/_actions/auth";
import { LoginForm } from "@/components/auth/login-form";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { isSupabaseMode } from "@/lib/config/env";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("تسجيل الدخول") };
}

export default async function LoginPage() {
  const { t } = await getI18n();
  const guestEnabled = !isSupabaseMode;
  const showDemoAccounts = process.env.NODE_ENV === "development" && !isSupabaseMode;
  return (
    <div className="container-page grid min-h-[calc(100svh-4rem)] items-center gap-8 py-10 lg:grid-cols-2">
      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-6 pt-6">
          <div className="space-y-2 text-center">
            <Logo className="justify-center" />
            <h1 className="text-xl font-bold">{t("مرحبًا بعودتك")}</h1>
            <p className="text-sm text-muted-foreground">
              {guestEnabled
                ? t("سجّل الدخول لإدارة مواعيدك، أو تابع كضيف.")
                : t("سجّل الدخول لإدارة مواعيدك.")}
            </p>
          </div>
          <LoginForm />
          {guestEnabled ? (
            <form action={guestLoginAction}>
              <Button type="submit" variant="outline" className="w-full">
                <UserRound className="size-4" />
                {t("المتابعة كضيف")}
              </Button>
            </form>
          ) : null}
          <p className="text-center text-sm text-muted-foreground">
            {t("ليس لديك حساب؟")}{" "}
            <Link href="/register" className="font-semibold text-primary">
              {t("أنشئ حسابًا")}
            </Link>
          </p>
          {showDemoAccounts ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/40 p-3 text-xs leading-6 text-muted-foreground">
              <p className="font-semibold text-foreground">
                {t("حسابات تجريبية")}
              </p>
              <p dir="ltr" className="text-start">
                patient@demo.com / patient123
              </p>
              <p dir="ltr" className="text-start">
                doctor@demo.com / doctor123
              </p>
              <p dir="ltr" className="text-start">
                admin@demo.com / admin123
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <div className="relative hidden h-[560px] overflow-hidden rounded-3xl lg:block">
        <Image
          src="/images/calm.jpg"
          alt={t("مساحة آمنة للرعاية النفسية")}
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-8 text-white">
          <p className="text-sm font-semibold text-white/80">{t("سكينة")}</p>
          <h2 className="mt-2 max-w-sm text-2xl font-bold leading-snug">
            {t("خطوة صغيرة نحو راحة أكبر.")}
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-7 text-white/80">
            {t("خصوصية تامة، وأوقات واضحة، وفريق يرافقك دون حكم.")}
          </p>
        </div>
      </div>
      <Link
        href="/"
        className="mx-auto inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" />
        {t("العودة للرئيسية")}
      </Link>
    </div>
  );
}
