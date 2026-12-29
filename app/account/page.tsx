import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Bell,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  CheckCircle2,
  Languages,
  LogIn,
  Mail,
  Stethoscope,
  UserRound,
  XCircle,
} from "lucide-react";

import { AppointmentCard } from "@/components/appointment-card";
import { EmptyState } from "@/components/empty-state";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/guards";
import type { Role } from "@/lib/domain/types";
import { localeLabel } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import { summarizePatientAppointments } from "@/lib/services/patient-summary";
import {
  getPastPatientAppointments,
  getUpcomingPatientAppointments,
} from "@/lib/services/queries";

/** Session-dependent page: never prerender a patient's dashboard. */
export const dynamic = "force-dynamic";

const ROLE_KEY: Record<Role, string> = {
  patient: "مريض",
  doctor: "طبيب",
  admin: "أدمن",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("حسابي"),
    robots: { index: false, follow: false },
  };
}

export default async function AccountPage() {
  const user = await requirePageUser();
  // Staff have their own dashboards; the patient account is patient-only.
  if (user.role !== "patient") {
    redirect(user.role === "doctor" ? "/doctor" : "/admin");
  }

  const { locale, t } = await getI18n();
  const [upcoming, past] = await Promise.all([
    getUpcomingPatientAppointments(user.id, locale),
    getPastPatientAppointments(user.id, locale),
  ]);
  const summary = summarizePatientAppointments(upcoming, past);
  const nextAppointments = upcoming.slice(0, 2);
  const initial = user.name.trim().charAt(0).toUpperCase() || "؟";

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("مساحتك")}
        title={t("حسابي")}
        description={t("بيانات حسابك ومواعيدك في مكان واحد.")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/account/notifications">
                <Bell className="size-4" aria-hidden="true" />
                {t("إشعاراتي")}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/book">
                <CalendarPlus className="size-4" aria-hidden="true" />
                {t("حجز جديد")}
              </Link>
            </Button>
          </>
        }
      />

      {user.isGuest ? (
        <Alert className="mb-6 border-dashed">
          <UserRound aria-hidden="true" />
          <AlertTitle>{t("أنت تتصفح كزائر")}</AlertTitle>
          <AlertDescription>
            {t(
              "الجلسة الحالية جلسة زائر؛ المواعيد المحفوظة هنا لا ترتبط بحساب دائم.",
            )}
          </AlertDescription>
          <div className="col-start-2 mt-2 flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/register">{t("إنشاء حساب")}</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/login">
                <LogIn className="size-4" />
                {t("سجّل الدخول")}
              </Link>
            </Button>
          </div>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("الملف الشخصي")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary"
                >
                  {initial}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-bold">{user.name}</p>
                  <Badge variant="secondary">{t(ROLE_KEY[user.role])}</Badge>
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <Mail
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      {t("البريد الإلكتروني")}
                    </dt>
                    <dd className="truncate font-medium" dir="ltr">
                      {user.email || "—"}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Languages
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs text-muted-foreground">
                      {t("لغة الواجهة")}
                    </dt>
                    <dd className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-medium">{localeLabel(locale)}</span>
                      <LanguageSwitcher compact />
                    </dd>
                  </div>
                </div>
              </dl>

              <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs leading-6 text-muted-foreground">
                {t(
                  "تعديل بيانات الحساب غير متاح بعد. تواصل مع فريق الرعاية لتحديث اسمك أو بريدك.",
                )}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("تنقّل سريع")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild variant="outline" className="justify-start">
                <Link href="/appointments">
                  <CalendarClock className="size-4" aria-hidden="true" />
                  {t("كل مواعيدي")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/account/notifications">
                  <Bell className="size-4" aria-hidden="true" />
                  {t("إشعاراتي")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/book">
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  {t("حجز جديد")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/doctors">
                  <Stethoscope className="size-4" aria-hidden="true" />
                  {t("تصفح الأطباء")}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <section aria-labelledby="account-summary">
            <h2 id="account-summary" className="mb-2 text-sm font-semibold">
              {t("ملخص المواعيد")}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                icon={CalendarClock}
                label={t("القادمة")}
                value={summary.upcoming}
              />
              <Stat
                icon={CalendarX2}
                label={t("بانتظار الموافقة")}
                value={summary.pending}
              />
              <Stat
                icon={CheckCircle2}
                label={t("مكتمل")}
                value={summary.completed}
              />
              <Stat
                icon={XCircle}
                label={t("ملغى")}
                value={summary.cancelled}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("إجمالي المواعيد")}: {summary.total} · {t("السابقة")}:{" "}
              {summary.past}
            </p>
          </section>

          <section aria-labelledby="account-upcoming" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="account-upcoming" className="text-sm font-semibold">
                {t("مواعيدك القادمة")}
              </h2>
              {summary.total > 0 ? (
                <Button asChild size="sm" variant="ghost">
                  <Link href="/appointments">{t("عرض الكل")}</Link>
                </Button>
              ) : null}
            </div>

            {summary.total === 0 ? (
              <EmptyState
                icon={CalendarCheck2}
                title={t("لا توجد مواعيد بعد")}
                description={t(
                  "احجز موعدك الأول وستجد هنا ملخصًا لكل ما يخصك.",
                )}
                action={
                  <Button asChild>
                    <Link href="/book">{t("احجز الآن")}</Link>
                  </Button>
                }
              />
            ) : nextAppointments.length === 0 ? (
              <EmptyState
                icon={CalendarX2}
                title={t("لا توجد مواعيد قادمة")}
                description={t(
                  "ستظهر هنا مواعيدك المكتملة أو الملغاة.",
                )}
                action={
                  <Button asChild variant="outline">
                    <Link href="/appointments">{t("كل مواعيدي")}</Link>
                  </Button>
                }
              />
            ) : (
              nextAppointments.map((appointment) => (
                <AppointmentCard
                  key={appointment.id}
                  appointment={appointment}
                />
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarClock;
  label: string;
  value: number;
}) {
  return (
    <Card size="sm" className="gap-2">
      <CardContent className="flex items-center gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight">{value}</p>
          <p className="truncate text-[11px] text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
