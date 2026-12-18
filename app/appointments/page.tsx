import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, CalendarX2 } from "lucide-react";

import { AppointmentCard } from "@/components/appointment-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { requirePageUser } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";
import {
  getPastPatientAppointments,
  getUpcomingPatientAppointments,
} from "@/lib/services/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("مواعيدي"),
    robots: { index: false, follow: false },
  };
}

export default async function AppointmentsPage() {
  const user = await requirePageUser();
  const { locale, t } = await getI18n();
  const upcoming = await getUpcomingPatientAppointments(user.id, locale);
  const past = await getPastPatientAppointments(user.id, locale);

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("مساحتك")}
        title={t("مواعيدي")}
        description={t(
          "تابع طلباتك، واعرف حالة كل موعد بوضوح. يمكنك الإلغاء أو التعديل حتى 24 ساعة قبل الموعد.",
        )}
        actions={
          <Button asChild>
            <Link href="/book">
              <CalendarPlus className="size-4" />
              {t("حجز جديد")}
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue="upcoming" className="space-y-4">
        <TabsList>
          <TabsTrigger value="upcoming">
            {t("القادمة")} ({upcoming.length})
          </TabsTrigger>
          <TabsTrigger value="past">
            {t("السابقة")} ({past.length})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming" className="space-y-3">
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={t("لا توجد مواعيد قادمة")}
              description={t(
                "ابدأ بحجز موعد مع أحد أخصائيينا. الرحلة تستغرق دقائق.",
              )}
              action={
                <Button asChild>
                  <Link href="/book">{t("احجز الآن")}</Link>
                </Button>
              }
            />
          ) : (
            upcoming.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
              />
            ))
          )}
        </TabsContent>
        <TabsContent value="past" className="space-y-3">
          {past.length === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={t("لا توجد مواعيد سابقة")}
              description={t(
                "ستظهر هنا مواعيدك المكتملة أو الملغاة.",
              )}
            />
          ) : (
            past.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
