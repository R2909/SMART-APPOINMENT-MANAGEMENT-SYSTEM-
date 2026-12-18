import type { Metadata } from "next";
import Link from "next/link";
import { Filter, UsersRound } from "lucide-react";

import { DoctorCard } from "@/components/doctor-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listDepartments, listDoctors } from "@/lib/services/catalog";
import { getDoctorsWithNextSlot } from "@/lib/services/queries";
import {
  localizeDepartment,
  localizeLanguage,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("الأطباء"),
    description: t(
      "يمكنك التصفية حسب القسم أو نوع الجلسة أو اللغة أو تفضيل الجنس. جميع الأطباء مرخصون ومتاحون للحجز.",
    ),
    path: "/doctors",
    locale,
  });
}

type SearchParams = Promise<{
  department?: string;
  session?: string;
  gender?: string;
  language?: string;
  service?: string;
}>;

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const { locale, t } = await getI18n();
  const departments = (await listDepartments()).map((department) =>
    localizeDepartment(department, locale),
  );
  const rawDoctors = await listDoctors();
  const allDoctors = await getDoctorsWithNextSlot(locale);
  const languages = Array.from(
    new Set(rawDoctors.flatMap((doctor) => doctor.languages)),
  );

  const filteredIds = new Set(
    rawDoctors
      .filter((doctor) => {
        if (params.department && doctor.departmentId !== params.department) {
          return false;
        }
        if (
          params.session &&
          !doctor.sessionTypes.includes(params.session as never)
        ) {
          return false;
        }
        if (params.gender && doctor.gender !== params.gender) return false;
        if (params.language && !doctor.languages.includes(params.language)) {
          return false;
        }
        return true;
      })
      .map((doctor) => doctor.id),
  );

  const doctors = allDoctors.filter((doctor) =>
    filteredIds.has(doctor.id),
  );

  const buildHref = (key: string, value?: string) => {
    const next = new URLSearchParams();
    if (params.department) next.set("department", params.department);
    if (params.session) next.set("session", params.session);
    if (params.gender) next.set("gender", params.gender);
    if (params.language) next.set("language", params.language);
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    return query ? `/doctors?${query}` : "/doctors";
  };

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("فريق الرعاية")}
        title={t("اختر من يناسبك")}
        description={t(
          "يمكنك التصفية حسب القسم أو نوع الجلسة أو اللغة أو تفضيل الجنس. جميع الأطباء مرخصون ومتاحون للحجز.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link href="/book">{t("حجز سريع")}</Link>
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Filter className="size-4 text-primary" />
          {t("تصفية النتائج")}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/doctors"
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              !params.department &&
                !params.session &&
                !params.gender &&
                !params.language
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {t("الكل")}
          </Link>
          {departments.map((department) => (
            <Link
              key={department.id}
              href={buildHref("department", department.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                params.department === department.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {department.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {[
            ["session", "online", t("عن بعد")],
            ["session", "in_person", t("حضوري")],
            ["gender", "female", t("طبيبات")],
            ["gender", "male", t("أطباء")],
          ].map(([key, value, label]) => (
            <Link
              key={`${key}-${value}`}
              href={buildHref(
                key,
                params[key as "session" | "gender"] === value
                  ? undefined
                  : value,
              )}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                params[key as "session" | "gender"] === value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            <Filter className="size-3.5" />
            {t("اللغة")}
          </span>
          {languages.map((language) => (
            <Link
              key={language}
              href={buildHref(
                "language",
                params.language === language ? undefined : language,
              )}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                params.language === language
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {localizeLanguage(language, locale)}
            </Link>
          ))}
        </div>
      </div>

      {doctors.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={t("لا يوجد أطباء بهذه التصفية")}
          description={t("جرّب إزالة بعض الفلاتر أو تصفح كل الأطباء.")}
          action={
            <Button asChild>
              <Link href="/doctors">{t("الكل")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {doctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={doctor}
              departmentName={doctor.departmentName}
              nextSlot={doctor.nextSlot}
            />
          ))}
        </div>
      )}
    </div>
  );
}
