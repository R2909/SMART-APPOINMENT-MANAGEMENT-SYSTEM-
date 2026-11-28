import type { Metadata } from "next";
import { CalendarRange, Clock3 } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageRole } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";
import { getDoctorSchedule } from "@/lib/services/schedule";
import { clinicDateToUtc, formatDateAr, weekdayName } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("أوقات العمل") };
}

export default async function DoctorSchedulePage() {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();
  if (!user.doctorId) return null;
  const { rules, exceptions } = await getDoctorSchedule(user.doctorId);

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("التوفر")}
        title={t("أوقات العمل")}
        description={t(
          "عرض لقواعد التوفّر الحالية. التعديل الكامل متاح للإدارة في هذا الإصدار.",
        )}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 pt-5">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <CalendarRange className="size-5 text-primary" />
              {t("القاعدة الأسبوعية")}
            </h2>
            <ul className="divide-y divide-border text-sm">
              {rules.map((rule) => (
                <li
                  key={`${rule.weekday}-${rule.startTime}`}
                  className="flex items-center justify-between py-2.5"
                >
                  <span className="font-medium">
                    {weekdayName(locale, rule.weekday)}
                  </span>
                  <span className="text-xs text-muted-foreground" dir="ltr">
                    {rule.startTime} – {rule.endTime}
                  </span>
                </li>
              ))}
            </ul>
            {rules.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("لا توجد قواعد بعد.")}
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 pt-5">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Clock3 className="size-5 text-primary" />
              {t("الاستثناءات")}
            </h2>
            {exceptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("لا توجد إجازات أو فترات محجوبة.")}
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {exceptions.map((exception, index) => (
                  <li
                    key={`${exception.date}-${index}`}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium">
                        {formatDateAr(
                          clinicDateToUtc(exception.date).toISOString(),
                          { day: "numeric", month: "long" },
                          locale,
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {exception.note
                          ? t(exception.note)
                          : exception.reason
                            ? t(exception.reason)
                            : t("استثناء")}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {exception.isClosed
                        ? t("مغلق")
                        : `${exception.startTime ?? ""} – ${exception.endTime ?? ""}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
