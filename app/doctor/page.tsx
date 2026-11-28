import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarClock,
  Clock3,
  UsersRound,
} from "lucide-react";

import { DoctorAppointmentActions } from "@/components/doctor/doctor-appointment-actions";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageRole } from "@/lib/auth/guards";
import { getDoctor } from "@/lib/services/catalog";
import {
  getDoctorAppointments,
  getTodayDoctorAppointments,
} from "@/lib/services/queries";
import {
  localizeDoctor,
  localizeServiceName,
  localizeSessionType,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("لوحة الطبيب") };
}

export default async function DoctorDashboardPage() {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();
  if (!user.doctorId) {
    return (
      <div className="container-page py-16">
        <p className="text-sm text-destructive">
          {t("هذا الحساب غير مرتبط بملف طبيب. تواصل مع الإدارة.")}
        </p>
      </div>
    );
  }
  const rawDoctor = await getDoctor(user.doctorId);
  const doctor = rawDoctor ? localizeDoctor(rawDoctor, locale) : undefined;
  const today = await getTodayDoctorAppointments(user.doctorId, locale);
  const all = await getDoctorAppointments(user.doctorId, locale);
  const upcoming = all.filter(
    (appointment) =>
      new Date(appointment.startAt) > new Date() &&
      appointment.status !== "cancelled",
  );
  const uniquePatients = new Set(all.map((appointment) => appointment.patientId))
    .size;

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("مساحة الطبيب")}
        title={t("مرحبًا، {name}", { name: doctor?.name ?? user.name })}
        description={t("مواعيدك اليوم، وحالة كل موعد في مكان واحد.")}
        actions={
          <Button asChild variant="outline">
            <Link href="/doctor/appointments">{t("كل المواعيد")}</Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={CalendarCheck2}
          label={t("مواعيد اليوم")}
          value={today.length}
        />
        <Stat
          icon={CalendarClock}
          label={t("قادمة")}
          value={upcoming.length}
        />
        <Stat icon={UsersRound} label={t("مراجعون")} value={uniquePatients} />
        <Stat
          icon={Clock3}
          label={t("بانتظار الموافقة")}
          value={all.filter((item) => item.status === "pending").length}
        />
      </div>

      <Card>
        <CardContent className="pt-5">
          <h2 className="mb-4 text-lg font-bold">{t("جدول اليوم")}</h2>
          {today.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {t("لا توجد مواعيد اليوم.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {today.map((appointment) => (
                <li
                  key={appointment.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-16 shrink-0 text-center">
                      <p className="text-sm font-bold">
                        {formatTime(appointment.startAt)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatDateAr(
                          appointment.startAt,
                          { weekday: "short" },
                          locale,
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {appointment.patientName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {localizeServiceName(appointment.serviceId, locale)} ·{" "}
                        {localizeSessionType(locale, appointment.sessionType)}
                      </p>
                      <div className="mt-1">
                        <StatusBadge status={appointment.status} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <DoctorAppointmentActions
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
