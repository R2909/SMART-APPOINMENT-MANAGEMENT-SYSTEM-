import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleSlash2,
  Clock3,
  Mail,
  Smartphone,
  XCircle,
} from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/guards";
import type {
  NotificationRecord,
  NotificationStatus,
} from "@/lib/domain/types";
import {
  localizeChannel,
  localizeNotificationTemplate,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import {
  getPatientNotifications,
  paginatePatientNotifications,
  parseNotificationsPage,
} from "@/lib/services/patient-notifications";
import { formatDateAr, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Session-dependent page: never prerender a patient's notification history. */
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_LABELS: Record<NotificationStatus, string> = {
  pending: "بانتظار الإرسال",
  sending: "قيد الإرسال",
  sent: "أُرسل",
  failed: "تعذّر الإرسال",
  suppressed: "لم يُرسل",
};

const STATUS_ICONS: Record<NotificationStatus, typeof Clock3> = {
  pending: Clock3,
  sending: Clock3,
  sent: CheckCircle2,
  failed: XCircle,
  suppressed: CircleSlash2,
};

const CHANNEL_ICONS: Record<NotificationRecord["channel"], typeof Mail> = {
  email: Mail,
  sms: Smartphone,
  in_app: Bell,
};

/** Same tonal pairs as `components/status-badge.tsx` so badges read identically. */
const STATUS_BADGE_CLASS: Record<NotificationStatus, string> = {
  pending: "border-warning/30 bg-warning/10 text-warning",
  sending: "border-warning/30 bg-warning/10 text-warning",
  sent: "border-success/30 bg-success/10 text-success",
  failed: "border-destructive/30 bg-destructive/10 text-destructive",
  suppressed: "border-border bg-muted text-muted-foreground",
};

function notificationsHref(page: number): string {
  return page <= 1
    ? "/account/notifications"
    : `/account/notifications?page=${page}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("إشعاراتي"),
    robots: { index: false, follow: false },
  };
}

export default async function AccountNotificationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requirePageUser();
  // Staff have their own dashboards; the patient inbox is patient-only.
  if (user.role !== "patient") {
    redirect(user.role === "doctor" ? "/doctor" : "/admin");
  }

  const { locale, t } = await getI18n();
  const requestedPage = parseNotificationsPage((await searchParams).page);
  const notifications = await getPatientNotifications(user.id);
  const result = paginatePatientNotifications(notifications, requestedPage);

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("الإشعارات")}
        title={t("إشعاراتي")}
        description={t(
          "سجلّ الإشعارات المرسلة إلى بريدك أو هاتفك وتنبيهاتك داخل التطبيق.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link href="/account">{t("العودة إلى حسابي")}</Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-5">
          {/* Keeps heading order h1 → h2 → h3 (EmptyState renders an h3). */}
          <h2 className="sr-only">{t("إشعاراتي")}</h2>
          {result.total === 0 ? (
            <EmptyState
              icon={Bell}
              title={t("لا توجد إشعارات بعد")}
              description={t(
                "ستظهر هنا الإشعارات المرتبطة بمواعيدك وحالة إرسالها.",
              )}
              action={
                <Button asChild variant="outline">
                  <Link href="/account">{t("العودة إلى حسابي")}</Link>
                </Button>
              }
            />
          ) : (
            <>
              <ul
                aria-label={t("إشعاراتي")}
                className="divide-y divide-border"
              >
                {result.items.map((record) => {
                  const status = record.status;
                  const StatusIcon = STATUS_ICONS[status] ?? Clock3;
                  const ChannelIcon =
                    CHANNEL_ICONS[record.channel] ?? Mail;
                  const isSent = status === "sent";
                  const isFailed = status === "failed";
                  return (
                    <li
                      key={record.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={
                            isSent
                              ? "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success"
                              : isFailed
                                ? "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive"
                                : "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
                          }
                        >
                          <StatusIcon
                            className="size-4"
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold break-words">
                            {localizeNotificationTemplate(
                              record.template,
                              locale,
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <ChannelIcon
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              {localizeChannel(record.channel, locale)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              {formatDateAr(
                                record.createdAt,
                                { weekday: undefined, year: "numeric" },
                                locale,
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock3
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              <span dir="ltr" className="tabular-nums">
                                {formatTime(record.createdAt)}
                              </span>{" "}
                              {t("بتوقيت مكة المكرمة")}
                            </span>
                          </div>
                          {isFailed ? (
                            <p className="text-xs font-medium text-destructive">
                              {t("تعذّر الإرسال")}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "self-start sm:self-auto",
                          STATUS_BADGE_CLASS[status],
                        )}
                      >
                        <StatusIcon aria-hidden="true" />
                        {t(STATUS_LABELS[status] ?? status)}
                      </Badge>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2 flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {t("عرض {from}–{to} من {total}", {
                    from: result.from,
                    to: result.to,
                    total: result.total,
                  })}
                </p>
                {result.totalPages > 1 ? (
                  <nav
                    aria-label={t("التنقل بين صفحات الإشعارات")}
                    className="flex items-center gap-2"
                  >
                    {result.page > 1 ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={notificationsHref(result.page - 1)}>
                          <ChevronLeft
                            className="size-4 rtl:hidden"
                            aria-hidden="true"
                          />
                          <ChevronRight
                            className="size-4 ltr:hidden"
                            aria-hidden="true"
                          />
                          {t("السابق")}
                        </Link>
                      </Button>
                    ) : null}
                    <span aria-current="page" className="tabular-nums">
                      {t("صفحة {page} من {totalPages}", {
                        page: result.page,
                        totalPages: result.totalPages,
                      })}
                    </span>
                    {result.page < result.totalPages ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={notificationsHref(result.page + 1)}>
                          {t("التالي")}
                          <ChevronRight
                            className="size-4 rtl:hidden"
                            aria-hidden="true"
                          />
                          <ChevronLeft
                            className="size-4 ltr:hidden"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    ) : null}
                  </nav>
                ) : null}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
