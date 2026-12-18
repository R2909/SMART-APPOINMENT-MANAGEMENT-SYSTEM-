import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { RegisterForm } from "@/components/auth/register-form";
import { Logo } from "@/components/logo";
import { Card, CardContent } from "@/components/ui/card";
import { isSupabaseMode } from "@/lib/config/env";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("إنشاء حساب"),
    description: t("دقيقة واحدة تفصلك عن حجز موعدك الأول."),
    path: "/register",
    locale,
  });
}

export default async function RegisterPage() {
  const { t } = await getI18n();
  const supabase = isSupabaseMode;
  return (
    <div className="container-page grid min-h-[calc(100svh-4rem)] items-center gap-8 py-10 lg:grid-cols-2">
      <div className="relative hidden h-[560px] overflow-hidden rounded-3xl lg:block">
        <Image
          src="/images/therapy.jpg"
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
            {t("مساحتك الخاصة للرعاية النفسية.")}
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-7 text-white/80">
            {supabase
              ? t(
                  "أنشئ حسابك بالبريد والاسم وكلمة المرور. قد نطلب تأكيد البريد حسب إعدادات المشروع.",
                )
              : t(
                  "أنشئ حسابك بالبريد والاسم وكلمة المرور فقط. لا نطلب تأكيدًا عبر البريد.",
                )}
          </p>
        </div>
      </div>
      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-6 pt-6">
          <div className="space-y-2 text-center">
            <Logo className="justify-center" />
            <h1 className="text-xl font-bold">{t("إنشاء حساب جديد")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("دقيقة واحدة تفصلك عن حجز موعدك الأول.")}
            </p>
          </div>
          <RegisterForm />
          <div className="flex items-start gap-2 rounded-xl bg-success/5 p-3 text-xs leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            <p>
              {supabase
                ? t(
                    "يُدار حسابك عبر Supabase Auth، وتُحمى بياناتك بسياسات RLS.",
                  )
                : t(
                    "بياناتك محفوظة محليًا في هذا العرض التجريبي، ولا تُرسل إلى أي خدمة خارجية.",
                  )}
            </p>
          </div>
          <p className="text-center text-sm text-muted-foreground">
            {t("لديك حساب بالفعل؟")}{" "}
            <Link href="/login" className="font-semibold text-primary">
              {t("سجّل الدخول")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
