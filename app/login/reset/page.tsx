import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ResetRequestForm } from "@/components/auth/reset-request-form";
import { Card, CardContent } from "@/components/ui/card";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("استعادة كلمة المرور"),
    description: t("اطلب رابطًا لإعادة تعيين كلمة المرور."),
    path: "/login/reset",
    locale,
    noindex: true,
  });
}

export default async function ResetRequestPage() {
  const { t } = await getI18n();
  return (
    <div className="container-page grid min-h-[calc(100svh-4rem)] items-center py-10">
      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-5 pt-6">
          <div className="space-y-2 text-center">
            <h1 className="text-xl font-bold">{t("استعادة كلمة المرور")}</h1>
            <p className="text-sm leading-7 text-muted-foreground">
              {t(
                "أدخل بريدك الإلكتروني وسنرسل لك رابطًا لإعادة التعيين إذا كان الحساب موجودًا.",
              )}
            </p>
          </div>
          <ResetRequestForm />
          <p className="text-center text-sm">
            <Link
              href="/login"
              className="inline-flex items-center gap-1 font-semibold text-primary"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {t("العودة لتسجيل الدخول")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
