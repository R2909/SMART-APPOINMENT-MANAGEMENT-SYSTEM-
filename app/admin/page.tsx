import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  Mail,
  Stethoscope,
  XCircle,
} from "lucide-react";

import { AdminAppointmentActions } from "@/components/admin/admin-appointment-actions";
import { BulkPendingActions } from "@/components/admin/bulk-pending-actions";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  getAdminStats,
  getPendingAppointments,
  getTodayAppointments,
} from "@/lib/services/queries";
import {
  localizeDoctorName,
  localizeServiceName,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("لوحة الإدارة") };
}

export default async function AdminDashboardPage() {
  const { locale, t } = await getI18n();
  const stats = await getAdminStats();
  const pending = await getPendingAppointments(locale);
  const today = await getTodayAppointments(locale);

  return (
    <div>
      <PageHeader
        eyebrow={t("تشغيل المركز")}
        title={t("نظرة عامة")}
        description={t(
          "راقب الطلبات المعلّقة، مواعيد اليوم، وحالة التشغيل.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/appointments">{t("كل المواعيد")}</Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={CalendarCheck2} label={t("مواعيد اليوم")} value={stats.today} />
        <Stat icon={Clock3} label={t("بانتظار الموافقة")} value={stats.pending} />
        <Stat icon={CalendarClock} label={t("مؤكدة")} value={stats.confirmed} />
        <Stat icon={XCircle} label={t("ملغاة")} value={stats.cancelled} />
        <Stat icon={Stethoscope} label={t("أطباء نشطون")} value={stats.doctors} />
        <Stat icon={CircleDollarSign} label={t("خدمات نشطة")} value={stats.services} />
        <Stat icon={Mail} label={t("رسائل صادرة")} value={stats.outbox} />
        <Stat icon={CalendarCheck2} label={t("مكتملة")} value={stats.completed} />
      </div>

      <Card className="mb-4">
        <CardContent className="pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">
                {t("طلبات بانتظار الموافقة")}
              </h2>
              <span className="rounded-full bg-warning/10 px-2 py-1 text-xs font-semibold text-warning">
                {pending.length}
              </span>
            </div>
            {pending.length > 0 ? (
              <BulkPendingActions
                appointmentIds={pending.map((appointment) => appointment.id)}
              />
            ) : null}
          </div>
          {pending.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {t("لا توجد طلبات معلّقة. كل شيء تحت السيطرة.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {pending.slice(0, 6).map((appointment) => (
                <li
                  key={appointment.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {appointment.patientName} ·{" "}
                      {localizeServiceName(appointment.serviceId, locale)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {localizeDoctorName(appointment.doctorId, locale)} ·{" "}
                      {formatDateAr(appointment.startAt, {}, locale)} ·{" "}
                      {formatTime(appointment.startAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <AdminAppointmentActions
                      appointmentId={appointment.id}
                      status={appointment.status}
                    />
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/appointments/${appointment.id}`}>
                        {t("تفاصيل")}
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <h2 className="mb-3 text-lg font-bold">{t("مواعيد اليوم")}</h2>
          {today.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {t("لا مواعيد اليوم.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {today.map((appointment) => (
                <li
                  key={appointment.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <span className="font-medium">
                    {formatTime(appointment.startAt)} ·{" "}
                    {appointment.patientName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {localizeDoctorName(appointment.doctorId, locale)} ·{" "}
                    {localizeServiceName(appointment.serviceId, locale)}
                  </span>
                  <StatusBadge status={appointment.status} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarCheck2;
  label: string;
  value: number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 pt-4">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
