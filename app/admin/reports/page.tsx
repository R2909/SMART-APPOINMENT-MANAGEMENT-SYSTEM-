import type { Metadata } from "next";
import { Download } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getI18n } from "@/lib/i18n/server";
import { addDaysKey, todayKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("التقارير"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminReportsPage() {
  const { t } = await getI18n();
  const today = todayKey();
  const defaultFrom = addDaysKey(today, -29);

  return (
    <div>
      <PageHeader
        eyebrow={t("إدارة")}
        title={t("التقارير")}
        description={t(
          "نزّل تقارير CSV للمواعيد وصندوق الصادر ضمن نطاق تاريخي، وتقرير الكتالوج الكامل. متاحة للإدارة فقط.",
        )}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="pt-5">
            <h2 className="text-lg font-bold">{t("تقرير المواعيد")}</h2>
            <p className="mt-1 mb-4 text-sm leading-7 text-muted-foreground">
              {t("تصدير المواعيد ضمن نطاق التاريخ المحدد بصيغة CSV.")}
            </p>
            <form
              method="get"
              action="/api/admin/reports/appointments"
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="appointments-from">{t("من تاريخ")}</Label>
                  <Input
                    id="appointments-from"
                    name="from"
                    type="date"
                    defaultValue={defaultFrom}
                    max={today}
                    dir="ltr"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="appointments-to">{t("إلى تاريخ")}</Label>
                  <Input
                    id="appointments-to"
                    name="to"
                    type="date"
                    defaultValue={today}
                    max={today}
                    dir="ltr"
                  />
                </div>
              </div>
              <Button type="submit">
                <Download className="size-4" />
                {t("تنزيل CSV")}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <h2 className="text-lg font-bold">{t("تقرير صندوق الصادر")}</h2>
            <p className="mt-1 mb-4 text-sm leading-7 text-muted-foreground">
              {t("تصدير الإشعارات الصادرة ضمن نطاق التاريخ المحدد بصيغة CSV.")}
            </p>
            <form
              method="get"
              action="/api/admin/reports/outbox"
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="outbox-from">{t("من تاريخ")}</Label>
                  <Input
                    id="outbox-from"
                    name="from"
                    type="date"
                    defaultValue={defaultFrom}
                    max={today}
                    dir="ltr"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="outbox-to">{t("إلى تاريخ")}</Label>
                  <Input
                    id="outbox-to"
                    name="to"
                    type="date"
                    defaultValue={today}
                    max={today}
                    dir="ltr"
                  />
                </div>
              </div>
              <Button type="submit">
                <Download className="size-4" />
                {t("تنزيل CSV")}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <h2 className="text-lg font-bold">{t("تقرير الكتالوج")}</h2>
            <p className="mt-1 mb-4 text-sm leading-7 text-muted-foreground">
              {t(
                "يصدّر شجرة الكتالوج (الأقسام ← الأطباء ← الخدمات) مع ملخّص مجمّع لكل عقدة بصيغة CSV.",
              )}
            </p>
            <form
              method="get"
              action="/api/admin/reports/catalog"
              className="space-y-4"
            >
              <Button type="submit">
                <Download className="size-4" />
                {t("تنزيل CSV")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <p className="mt-4 rounded-xl border border-border bg-card p-3 text-xs leading-6 text-muted-foreground">
        {t(
          "يسري النطاق الزمني على تقريري المواعيد وصندوق الصادر فقط، ويشمل تاريخي البداية والنهاية (شاملًا) بتوقيت المركز؛ إن تُرك الحقلان فارغين يُستخدم آخر 30 يومًا. يُصدَّر تقرير الكتالوج دائمًا كلقطة حالية للشجرة. ملفات CSV بترميز UTF-8 ومتاحة للإدارة فقط.",
        )}
      </p>
    </div>
  );
}
