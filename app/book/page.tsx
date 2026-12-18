import type { Metadata } from "next";
import { CalendarHeart } from "lucide-react";

import { BookingWizard } from "@/components/booking/booking-wizard";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth/session";
import {
  listDoctorServiceLinks,
  listDoctors,
  listServices,
} from "@/lib/services/catalog";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";
import {
  CLINIC_TIMEZONE,
  addDaysKey,
  clinicDateToUtc,
  formatDateAr,
  formatShortDate,
  intlLocale,
  todayKey,
} from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("حجز موعد"),
    description: t(
      "أربع خطوات فقط: الخدمة، الطبيب والوقت، بياناتك، ثم المراجعة. طلبك يبقى بانتظار موافقة الإدارة.",
    ),
    path: "/book",
    locale,
    noindex: true,
  });
}

type SearchParams = Promise<{
  service?: string;
  doctor?: string;
  slot?: string;
}>;

export default async function BookPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const user = await getSession();
  const { locale, t } = await getI18n();
  const services = (await listServices()).map((service) =>
    localizeService(service, locale),
  );
  const doctors = (await listDoctors()).map((doctor) => ({
    ...localizeDoctor(doctor, locale),
    departmentName: localizeDepartmentName(doctor.departmentId, locale),
  }));
  const links = await listDoctorServiceLinks();

  const today = todayKey();
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = addDaysKey(today, index);
    const iso = clinicDateToUtc(date).toISOString();
    return {
      date,
      label: formatDateAr(
        iso,
        { weekday: "long", day: "numeric", month: "long" },
        locale,
      ),
      short: formatShortDate(iso, locale),
      weekday: new Intl.DateTimeFormat(intlLocale(locale), {
        timeZone: CLINIC_TIMEZONE,
        weekday: "long",
      }).format(new Date(iso)),
    };
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("حجز موعد")}
        title={t("احجز بخطوات واضحة")}
        description={t(
          "أربع خطوات فقط: الخدمة، الطبيب والوقت، بياناتك، ثم المراجعة. طلبك يبقى بانتظار موافقة الإدارة.",
        )}
        actions={
          <span className="hidden items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary sm:inline-flex">
            <CalendarHeart className="size-3.5" />
            {t("حتى 14 يومًا")}
          </span>
        }
      />
      <BookingWizard
        services={services}
        doctors={doctors}
        links={links}
        days={days}
        initialServiceId={params.service}
        initialDoctorId={params.doctor}
        initialSlot={params.slot}
        isAuthenticated={Boolean(user)}
      />
    </div>
  );
}
