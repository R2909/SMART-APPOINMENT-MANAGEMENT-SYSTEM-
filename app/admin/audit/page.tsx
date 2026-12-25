import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AUDIT_EVENT_TYPES,
  filterAuditEvents,
  parseAuditFilter,
} from "@/lib/services/audit-log";
import { getAudit } from "@/lib/services/queries";
import { localizeAuditSummary } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("سجل التدقيق"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { locale, t } = await getI18n();
  const filter = parseAuditFilter(await searchParams);
  const events = filterAuditEvents(await getAudit(), filter);

  return (
    <div>
      <PageHeader
        eyebrow={t("الإدارة")}
        title={t("سجل التدقيق")}
        description={t("سجل أحداث المواعيد: من قام بالإجراء ومتى وأي موعد تأثر.")}
      />

      <Card className="mb-4">
        <CardContent className="pt-5">
          <form
            method="get"
            action="/admin/audit"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto] lg:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="audit-type">{t("نوع الحدث")}</Label>
              <select
                id="audit-type"
                name="type"
                defaultValue={filter.type ?? ""}
                className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">{t("كل الأنواع")}</option>
                {AUDIT_EVENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {localizeAuditSummary(type, locale)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-actor">{t("الفاعل")}</Label>
              <Input
                id="audit-actor"
                name="actor"
                defaultValue={filter.actor ?? ""}
                placeholder={t("الاسم أو المعرّف")}
                maxLength={80}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-from">{t("من تاريخ")}</Label>
              <Input
                id="audit-from"
                name="from"
                type="date"
                defaultValue={filter.from ?? ""}
                dir="ltr"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-to">{t("إلى تاريخ")}</Label>
              <Input
                id="audit-to"
                name="to"
                type="date"
                defaultValue={filter.to ?? ""}
                dir="ltr"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary">
                {t("تطبيق")}
              </Button>
              <Button asChild variant="ghost">
                <Link href="/admin/audit">{t("مسح الفلاتر")}</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          {events.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t("لا توجد أحداث مطابقة.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {events.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {localizeAuditSummary(event.type, locale)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {event.actorName} · {formatDateAr(event.createdAt, {}, locale)}{" "}
                      · {formatTime(event.createdAt)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {event.summary}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="outline">{event.type}</Badge>
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/appointments/${event.appointmentId}`}>
                        {t("عرض الموعد")}
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
