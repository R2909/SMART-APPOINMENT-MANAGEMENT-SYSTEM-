import Link from "next/link";
import { HeartPulse, Mail, MapPin, Phone } from "lucide-react";

import { getI18n } from "@/lib/i18n/server";

export async function SiteFooter() {
  const { t } = await getI18n();
  return (
    <footer className="mt-20 border-t border-border bg-card">
      <div className="container-page grid gap-10 py-12 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <HeartPulse className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold">
              {t("سكينة للصحة النفسية")}
            </span>
          </div>
          <p className="max-w-md text-sm leading-7 text-muted-foreground">
            {t(
              "مساحة آمنة ودافئة لحجز مواعيد الرعاية النفسية. نرافقك بخطوات واضحة وبخصوصية تامة، دون وصمة ودون تعقيد.",
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("هذا النظام عرض تجريبي ببيانات ثابتة، وليس سجلًا طبيًا.")}
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold">{t("تنقّل سريع")}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              <Link className="hover:text-foreground" href="/doctors">
                {t("الأطباء")}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground" href="/book">
                {t("حجز موعد")}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground" href="/assistant">
                {t("المساعد الذكي")}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground" href="/appointments">
                {t("مواعيدي")}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold">{t("تواصل معنا")}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <Phone className="size-4" />
              <span dir="ltr">+966 11 000 0000</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="size-4" />
              <span dir="ltr">care@sakina.demo</span>
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="size-4" />
              {t("الرياض، المملكة العربية السعودية")}
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border py-4">
        <div className="container-page flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
          <p>
            © {new Date().getFullYear()} {t("سكينة")}.{" "}
            {t("جميع الحقوق محفوظة.")}
          </p>
          <p>{t("صُمم بعناية للصحة النفسية · بيانات تجريبية")}</p>
        </div>
      </div>
    </footer>
  );
}
