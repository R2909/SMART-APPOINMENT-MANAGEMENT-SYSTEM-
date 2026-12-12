import type { Metadata } from "next";

import { AvailabilityEditor } from "@/components/doctor/availability-editor";
import { DoctorBlockedState } from "@/components/doctor/doctor-blocked-state";
import { PageHeader } from "@/components/page-header";
import { requirePageRole } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";
import { getDoctorAppointments } from "@/lib/services/queries";
import { getDoctorSchedule } from "@/lib/services/schedule";
import { todayInClinic } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("أوقات العمل") };
}

export default async function DoctorSchedulePage() {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();
  if (!user.doctorId) return <DoctorBlockedState />;

  const [{ rules, exceptions }, appointments] = await Promise.all([
    getDoctorSchedule(user.doctorId),
    getDoctorAppointments(user.doctorId, locale),
  ]);
  const now = Date.now();
  const upcomingCount = appointments.filter(
    (appointment) =>
      new Date(appointment.startAt).getTime() > now &&
      appointment.status !== "cancelled",
  ).length;

  return (
    <div>
      <PageHeader
        eyebrow={t("التوفر")}
        title={t("أوقات العمل")}
        description={t(
          "حدّد أيام عملك الأسبوعية والاستثناءات. يمكنك تعديل جدولك فقط — تعديل جداول الأطباء الآخرين متاح للإدارة.",
        )}
      />
      <AvailabilityEditor
        initialRules={rules}
        initialExceptions={exceptions}
        upcomingCount={upcomingCount}
        today={todayInClinic()}
      />
    </div>
  );
}
