import type { Metadata } from "next";
import Link from "next/link";
import { CalendarX2, ChevronLeft, ChevronRight, Filter, X } from "lucide-react";

import { DoctorAppointmentActions } from "@/components/doctor/doctor-appointment-actions";
import { DoctorBlockedState } from "@/components/doctor/doctor-blocked-state";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePageRole } from "@/lib/auth/guards";
import {
  DOCTOR_APPOINTMENT_TABS,
  filterDoctorAppointments,
  getUpcomingDoctorAppointments,
  paginateDoctorAppointments,
  parseDoctorAppointmentsQuery,
  sortDoctorAppointmentsDesc,
  type DoctorAppointmentTab,
  type DoctorAppointmentsQuery,
} from "@/lib/services/doctor-appointments";
import { getDoctorAppointments } from "@/lib/services/queries";
import { localizeServiceName } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TAB_LABELS: Record<DoctorAppointmentTab, string> = {
  all: "الكل",
  upcoming: "قادمة",
  pending: "بانتظار الموافقة",
  confirmed: "مؤكد",
  completed: "مكتمل",
  cancelled: "ملغى",
  no_show: "لم يحضر",
};

function appointmentsHref(query: {
  tab: DoctorAppointmentTab;
  from?: string;
  to?: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  if (query.tab !== "all") params.set("status", query.tab);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page > 1) params.set("page", String(query.page));
  const qs = params.toString();
  return qs ? `/doctor/appointments?${qs}` : "/doctor/appointments";
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("كل مواعيدي") };
}

export default async function DoctorAppointmentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();
  if (!user.doctorId) return <DoctorBlockedState />;

  const query = parseDoctorAppointmentsQuery(await searchParams);
  const all = await getDoctorAppointments(user.doctorId, locale);
  const now = Date.now();

  // Counts per tab respect the active date range, but not the active status.
  const dateScoped = filterDoctorAppointments(
    all,
    { tab: "all", from: query.from, to: query.to },
    now,
  );
  const counts = new Map<DoctorAppointmentTab, number>();
  for (const tab of DOCTOR_APPOINTMENT_TABS) {
    counts.set(
      tab,
      tab === "all"
        ? dateScoped.length
        : tab === "upcoming"
          ? getUpcomingDoctorAppointments(dateScoped, now).length
          : dateScoped.filter((item) => item.status === tab).length,
    );
  }

  const filtered = sortDoctorAppointmentsDesc(
    filterDoctorAppointments(all, query, now),
  );
  const result = paginateDoctorAppointments(filtered, query.page);
  const firstRow =
    result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastRow = Math.min(result.total, result.page * result.pageSize);

  const baseQuery: Pick<DoctorAppointmentsQuery, "tab" | "from" | "to"> = {
    tab: query.tab,
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
  };

  return (
    <div>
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

      <div className="mb-4 space-y-3">
        <nav
          aria-label={t("تصفية حسب الحالة")}
          className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1 sm:flex-nowrap sm:overflow-x-auto"
        >
          {DOCTOR_APPOINTMENT_TABS.map((tab) => {
            const active = tab === query.tab;
            return (
              <Link
                key={tab}
                href={appointmentsHref({
                  tab,
                  from: query.from,
                  to: query.to,
                  page: 1,
                })}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    : "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                }
              >
                {t(TAB_LABELS[tab])}
                <span className="tabular-nums text-xs">
                  {counts.get(tab) ?? 0}
                </span>
              </Link>
            );
          })}
        </nav>

        <Card>
          <CardContent className="pt-5">
            <form
              method="get"
              action="/doctor/appointments"
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            >
              {query.tab !== "all" ? (
                <input type="hidden" name="status" value={query.tab} />
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="doctor-from">{t("من تاريخ")}</Label>
                <Input
                  id="doctor-from"
                  name="from"
                  type="date"
                  defaultValue={query.from ?? ""}
                  dir="ltr"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doctor-to">{t("إلى تاريخ")}</Label>
                <Input
                  id="doctor-to"
                  name="to"
                  type="date"
                  defaultValue={query.to ?? ""}
                  dir="ltr"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="secondary">
                  <Filter className="size-4" aria-hidden="true" />
                  {t("تطبيق")}
                </Button>
                <Button asChild variant="ghost">
                  <Link
                    href={appointmentsHref({ tab: query.tab, page: 1 })}
                  >
                    <X className="size-4" aria-hidden="true" />
                    {t("مسح الفلاتر")}
                  </Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-5">
          {all.length === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={t("لا توجد مواعيد بعد")}
              description={t(
                "عندما يحجز المراجعون مواعيدك ستظهر هنا مع إمكانية إكمال الموعد أو تسجيل عدم الحضور.",
              )}
              action={
                <Button asChild variant="outline">
                  <Link href="/doctor/schedule">{t("راجع أوقات العمل")}</Link>
                </Button>
              }
            />
          ) : result.items.length === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={t("لا توجد مواعيد مطابقة")}
              description={t(
                "جرّب تغيير الحالة أو نطاق التاريخ لعرض مواعيد أخرى.",
              )}
              action={
                <Button asChild variant="outline">
                  <Link href="/doctor/appointments">{t("مسح الفلاتر")}</Link>
                </Button>
              }
            />
          ) : (
            <>
              <div
                role="region"
                aria-label={t("جدول المواعيد")}
                tabIndex={0}
                className="overflow-x-auto focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
              <table className="w-full min-w-[720px] text-start text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("المريض")}
                    </th>
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("التاريخ")}
                    </th>
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("الوقت")}
                    </th>
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("الخدمة")}
                    </th>
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("الحالة")}
                    </th>
                    <th scope="col" className="p-3 text-start font-medium">
                      {t("إجراءات")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="border-b border-border/60"
                    >
                      <td className="p-3 font-medium">
                        {appointment.patientName}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {formatDateAr(appointment.startAt, {}, locale)}
                      </td>
                      <td className="p-3 text-xs">
                        {formatTime(appointment.startAt)}
                      </td>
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
                            patientName={appointment.patientName}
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
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {t("عرض {from}–{to} من {total}", {
                    from: firstRow,
                    to: lastRow,
                    total: result.total,
                  })}
                </p>
                {result.totalPages > 1 ? (
                  <div className="flex items-center gap-2">
                    {result.page > 1 ? (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={appointmentsHref({
                            ...baseQuery,
                            page: result.page - 1,
                          })}
                        >
                          <ChevronLeft className="size-4 rtl:hidden" aria-hidden="true" />
                          <ChevronRight className="size-4 ltr:hidden" aria-hidden="true" />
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
                        <Link
                          href={appointmentsHref({
                            ...baseQuery,
                            page: result.page + 1,
                          })}
                        >
                          {t("التالي")}
                          <ChevronRight className="size-4 rtl:hidden" aria-hidden="true" />
                          <ChevronLeft className="size-4 ltr:hidden" aria-hidden="true" />
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
