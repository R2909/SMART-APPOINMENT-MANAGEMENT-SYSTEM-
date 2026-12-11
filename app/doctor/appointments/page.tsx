import type { Metadata } from "next";
import Link from "next/link";

import { DoctorAppointmentActions } from "@/components/doctor/doctor-appointment-actions";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageRole } from "@/lib/auth/guards";
import { getDoctorAppointments } from "@/lib/services/queries";
import { localizeServiceName } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("كل مواعيدي") };
}

export default async function DoctorAppointmentsPage() {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();
  if (!user.doctorId) return null;
  const appointments = (await getDoctorAppointments(user.doctorId, locale)).reverse();

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("سجل المواعيد")}
        title={t("كل مواعيدي")}
        description={t(
          "راجع المواعيد القادمة والسابقة، وأكمل أو سجّل عدم الحضور.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link href="/doctor">{t("لوحة اليوم")}</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="overflow-x-auto pt-5">
          <table className="w-full min-w-[720px] text-start text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="p-3 text-start font-medium">{t("المريض")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("التاريخ")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("الوقت")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("الخدمة")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("الحالة")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("إجراءات")}</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((appointment) => (
                <tr key={appointment.id} className="border-b border-border/60">
                  <td className="p-3 font-medium">{appointment.patientName}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDateAr(appointment.startAt, {}, locale)}
                  </td>
                  <td className="p-3 text-xs">{formatTime(appointment.startAt)}</td>
                  <td className="p-3 text-xs">
                    {localizeServiceName(appointment.serviceId, locale)}
                  </td>
                  <td className="p-3">
                    <StatusBadge status={appointment.status} />
                  </td>
                  <td className="p-3">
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {appointments.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t("لا توجد مواعيد بعد.")}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
