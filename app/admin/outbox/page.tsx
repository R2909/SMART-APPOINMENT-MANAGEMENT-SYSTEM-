import type { Metadata } from "next";
import { MailCheck, MailX } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getOutbox } from "@/lib/services/queries";
import {
  localizeChannel,
  localizeNotificationTemplate,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("صندوق الصادر") };
}

export default async function AdminOutboxPage() {
  const { locale, t } = await getI18n();
  const outbox = await getOutbox();

  return (
    <div>
      <PageHeader
        eyebrow={t("الإشعارات")}
        title={t("صندوق الصادر")}
        description={t(
          "محاكاة لإشعارات البريد والرسائل. لا تُرسل رسائل حقيقية في هذا العرض.",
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
              {outbox.map((record) => (
                <li
                  key={record.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={
                        record.status === "sent"
                          ? "mt-0.5 flex size-9 items-center justify-center rounded-xl bg-success/10 text-success"
                          : "mt-0.5 flex size-9 items-center justify-center rounded-xl bg-destructive/10 text-destructive"
                      }
                    >
                      {record.status === "sent" ? (
                        <MailCheck className="size-4" />
                      ) : (
                        <MailX className="size-4" />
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
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatDateAr(
                          record.createdAt,
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                          locale,
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      {localizeChannel(record.channel, locale)}
                    </Badge>
                    <Badge
                      variant={
                        record.status === "sent" ? "default" : "destructive"
                      }
                    >
                      {record.status === "sent" ? t("أُرسل") : t("فشل")}
                    </Badge>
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
