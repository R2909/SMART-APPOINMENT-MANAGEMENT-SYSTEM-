import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  FileText,
  History,
  MapPin,
  Stethoscope,
  Video,
} from "lucide-react";

import { AppointmentActions } from "@/components/appointment-actions";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { requirePageUser } from "@/lib/auth/guards";
import { getAppointmentForUser } from "@/lib/services/queries";
import { listAuditEvents } from "@/lib/services/events";
import {
  localizeAuditSummary,
  localizeDoctorName,
  localizeDoctorTitle,
  localizeServiceName,
  localizeSessionType,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { intlLocale } from "@/lib/time";
import {
  addDaysKey,
  clinicDateToUtc,
  formatDateAr,
  formatSecondaryTime,
  formatShortDate,
  formatTime,
  isPastCutoff,
  todayKey,
} from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("تفاصيل الموعد"),
    robots: { index: false, follow: false },
  };
}

export default async function AppointmentDetailPage({
  params,
}: {
  params: Params;
}) {
  const { id } = await params;
  const user = await requirePageUser();
  const { locale, t } = await getI18n();
  const appointment = await getAppointmentForUser(id, user, locale);
  if (!appointment) notFound();

  const canManageStatus = ["pending", "confirmed"].includes(
    appointment.status,
  );
  const cutoff = isPastCutoff(appointment.startAt);
  const canCancel =
    canManageStatus && (user.role !== "patient" || !cutoff);
  const canReschedule =
    canManageStatus && (user.role !== "patient" || !cutoff);

  const today = todayKey();
  const days = Array.from({ length: 10 }, (_, index) => {
    const date = addDaysKey(today, index);
    const iso = clinicDateToUtc(date).toISOString();
    return {
      date,
      label: formatShortDate(iso, locale),
      short: new Intl.DateTimeFormat(intlLocale(locale), {
        timeZone: "Asia/Riyadh",
        weekday: "short",
      }).format(new Date(iso)),
    };
  });

  const events = (await listAuditEvents(appointment.id)).slice(0, 6);

  return (
    <div className="container-page py-10">
      <Link
        href="/appointments"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" />
        {t("مواعيدي")}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-5 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative size-14 overflow-hidden rounded-2xl bg-muted">
                    <Image
                      src={appointment.doctorImage}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold">
                      {localizeDoctorName(appointment.doctorId, locale)}
                    </h1>
                    <p className="text-xs text-muted-foreground">
                      {localizeDoctorTitle(appointment.doctorId, locale)}
                    </p>
                  </div>
                </div>
                <StatusBadge status={appointment.status} />
              </div>

              {appointment.status === "pending" ? (
                <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-xs leading-6 text-warning">
                  {t("طلبك بانتظار موافقة فريق الإدارة. سنحدّث الحالة هنا.")}
                </div>
              ) : null}

              <Separator />

              <div className="grid gap-4 sm:grid-cols-2">
                <Detail
                  icon={CalendarDays}
                  label={t("التاريخ")}
                  value={formatDateAr(appointment.startAt, {}, locale)}
                />
                <Detail
                  icon={Clock3}
                  label={t("الوقت")}
                  value={`${formatTime(appointment.startAt)} ${t("بتوقيت مكة المكرمة")}`}
                  hint={
                    formatSecondaryTime(appointment.startAt) !==
                    formatTime(appointment.startAt)
                      ? `${formatSecondaryTime(appointment.startAt)} ${t("بتوقيت تركيا")}`
                      : undefined
                  }
                />
                <Detail
                  icon={Stethoscope}
                  label={t("الخدمة")}
                  value={`${localizeServiceName(appointment.serviceId, locale)} (${appointment.serviceDuration} ${t("دقيقة")})`}
                />
                <Detail
                  icon={
                    appointment.sessionType === "online" ? Video : MapPin
                  }
                  label={t("نوع الجلسة")}
                  value={localizeSessionType(locale, appointment.sessionType)}
                />
              </div>

              {appointment.reason ? (
                <div className="rounded-xl bg-muted/50 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <FileText className="size-3.5" />
                    {t("سبب الزيارة (يظهر للطبيب فقط)")}
                  </p>
                  <p className="mt-1 text-sm">{appointment.reason}</p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link href="/appointments">{t("العودة للمواعيد")}</Link>
                </Button>
                <AppointmentActions
                  appointmentId={appointment.id}
                  doctorId={appointment.doctorId}
                  serviceId={appointment.serviceId}
                  days={days}
                  canCancel={canCancel}
                  canReschedule={canReschedule}
                  appointmentStatus={appointment.status}
                  actorRole={user.role}
                  isOwner={
                    user.role === "doctor" &&
                    user.doctorId === appointment.doctorId
                  }
                />
              </div>
              {!canManageStatus ? (
                <p className="text-xs text-muted-foreground">
                  {t("هذا الموعد مغلق للتعديل لأنه")}{" "}
                  {appointment.status === "completed"
                    ? t("مكتمل")
                    : t("ملغى")}
                  .
                </p>
              ) : cutoff && user.role === "patient" ? (
                <p className="text-xs text-warning">
                  {t(
                    "مرّت نافذة الإلغاء (24 ساعة). تواصل مع فريق الرعاية للمساعدة.",
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-3 pt-5">
              <p className="flex items-center gap-2 text-sm font-bold">
                <History className="size-4 text-primary" />
                {t("سجل الموعد")}
              </p>
              {events.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t("لا توجد أحداث بعد.")}
                </p>
              ) : (
                <ol className="space-y-3">
                  {events.map((event) => (
                    <li key={event.id} className="flex gap-2.5">
                      <span className="mt-1 size-2 shrink-0 rounded-full bg-primary/50" />
                      <div>
                        <p className="text-xs font-medium">
                          {localizeAuditSummary(event.type, locale)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {formatDateAr(
                            event.createdAt,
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
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
          <div className="rounded-xl border border-border bg-card p-3 text-xs leading-6 text-muted-foreground">
            <p className="font-semibold text-foreground">
              {t("سياسة الإلغاء")}
            </p>
            <p className="mt-1">
              {t(
                "يمكنك الإلغاء أو إعادة الجدولة حتى 24 ساعة قبل بداية الموعد. الإدارة تستطيع تجاوز ذلك عند الحاجة.",
              )}
            </p>
            <Badge variant="outline" className="mt-2 text-[10px]">
              {t("عرض تجريبي · بيانات محلية")}
            </Badge>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof CalendarDays;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
        {hint ? (
          <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}
