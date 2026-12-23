import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";

import { ResetConfirmForm } from "@/components/auth/reset-confirm-form";
import { Card, CardContent } from "@/components/ui/card";
import { isSupabaseMode } from "@/lib/config/env";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";

type SearchParams = Promise<{
  token?: string;
  error?: string;
  code?: string;
}>;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("تعيين كلمة مرور جديدة"),
    description: t("اختر كلمة مرور جديدة لحسابك."),
    path: "/login/reset/confirm",
    locale,
    noindex: true,
  });
}

export default async function ResetConfirmPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { t } = await getI18n();
  const params = await searchParams;
  const token =
    typeof params.token === "string" && params.token.trim()
      ? params.token.trim()
      : undefined;
  const errorParam =
    typeof params.error === "string" ? params.error : undefined;
  const initialError =
    errorParam === "expired" || errorParam === "access_denied"
      ? "رابط إعادة التعيين منتهي الصلاحية. اطلب رابطًا جديدًا."
      : undefined;
  const missingStaticToken = !isSupabaseMode && !token && !initialError;

  return (
    <div className="container-page grid min-h-[calc(100svh-4rem)] items-center py-10">
      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-5 pt-6">
          <div className="space-y-2 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <KeyRound className="size-6" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-bold">{t("تعيين كلمة مرور جديدة")}</h1>
            <p className="text-sm leading-7 text-muted-foreground">
              {t("اختر كلمة مرور جديدة لحسابك (6 أحرف على الأقل).")}
            </p>
          </div>

          {missingStaticToken ? (
            <div className="space-y-3 rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              <p>{t("رابط إعادة التعيين غير صالح أو منتهي الصلاحية.")}</p>
              <Link
                href="/login/reset"
                className="font-semibold text-primary underline"
              >
                {t("اطلب رابطًا جديدًا")}
              </Link>
            </div>
          ) : (
            <ResetConfirmForm token={token} initialError={initialError} />
          )}

          <p className="text-center text-sm">
            <Link
              href="/login"
              className="font-semibold text-primary underline"
            >
              {t("العودة لتسجيل الدخول")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
