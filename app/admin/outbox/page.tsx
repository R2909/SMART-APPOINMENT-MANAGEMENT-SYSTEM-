import type { Metadata } from "next";
import { Clock3, MailCheck, MailX } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getOutbox } from "@/lib/services/queries";
import {
  localizeChannel,
  localizeNotificationTemplate,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { dateKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("صندوق الصادر") };
}

const STATUS_LABELS: Record<string, string> = {
  sent: "أُرسل",
  failed: "فشل",
  pending: "بانتظار الإرسال",
  sending: "قيد الإرسال",
  suppressed: "مُستبعد",
};

export default async function AdminOutboxPage() {
  const { locale, t } = await getI18n();
  const outbox = await getOutbox();

  return (
    <div>
      <PageHeader
        eyebrow={t("الإشعارات")}
        title={t("صندوق الصادر")}
        description={t(
          "قائمة انتظار الإشعارات وحالة كل محاولة إرسال. لا تُرسل رسائل حقيقية في هذا العرض.",
        )}
      />
      <Card>
        <CardContent className="pt-5">
          {outbox.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t(
                "لا توجد إشعارات بعد. ستظهر هنا عند حجز أو تأكيد أو إلغاء موعد.",
              )}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {outbox.map((record) => {
                const status = record.status;
                const isSent = status === "sent";
                const isFailed = status === "failed";
                return (
                  <li
                    key={record.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={
                          isSent
                            ? "mt-0.5 flex size-9 items-center justify-center rounded-xl bg-success/10 text-success"
                            : isFailed
                              ? "mt-0.5 flex size-9 items-center justify-center rounded-xl bg-destructive/10 text-destructive"
                              : "mt-0.5 flex size-9 items-center justify-center rounded-xl bg-warning/10 text-warning"
                        }
                      >
                        {isSent ? (
                          <MailCheck className="size-4" aria-hidden="true" />
                        ) : isFailed ? (
                          <MailX className="size-4" aria-hidden="true" />
                        ) : (
                          <Clock3 className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <p className="text-sm font-semibold">
                          {localizeNotificationTemplate(
                            record.template,
                            locale,
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground" dir="ltr">
                          {record.recipient}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {`${dateKey(new Date(record.createdAt))} · ${new Date(record.createdAt).toLocaleTimeString(
                            locale === "ar" ? "ar-SA" : locale === "tr" ? "tr-TR" : "en-US",
                            { hour: "2-digit", minute: "2-digit" },
                          )}`}
                          {record.attempts
                            ? ` · ${t("المحاولات: {n}", { n: record.attempts })}`
                            : ""}
                        </p>
                        {record.error ? (
                          <p className="mt-0.5 text-xs text-destructive" dir="ltr">
                            {record.error}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {localizeChannel(record.channel, locale)}
                      </Badge>
                      <Badge
                        variant={
                          isSent
                            ? "default"
                            : isFailed
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {t(STATUS_LABELS[status] ?? status)}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
