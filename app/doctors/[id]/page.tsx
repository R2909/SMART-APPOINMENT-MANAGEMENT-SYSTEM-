import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  GraduationCap,
  Languages,
  ShieldCheck,
} from "lucide-react";

import { JsonLd } from "@/components/json-ld";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getAvailability } from "@/lib/services/availability";
import { getDoctorPublicDetails } from "@/lib/services/queries";
import { localizeSessionType } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { absoluteUrl, buildPageMetadata } from "@/lib/seo";
import {
  clinicDateToUtc,
  formatDateAr,
  todayKey,
} from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const { locale, t } = await getI18n();
  const doctor = await getDoctorPublicDetails(id, locale);
  return buildPageMetadata({
    title: doctor?.name ?? "Doctor",
    description:
      doctor?.bio ?? t("تعرّف على الطبيب، تخصصه، ولغاته قبل الحجز."),
    path: `/doctors/${id}`,
    locale,
    noindex: !doctor,
  });
}

export default async function DoctorPage({ params }: { params: Params }) {
  const { id } = await params;
  const { locale, t } = await getI18n();
  const doctor = await getDoctorPublicDetails(id, locale);
  if (!doctor) notFound();
  const primaryService = doctor.services[0];
  const availability = primaryService
    ? await getAvailability(doctor.id, primaryService.id, todayKey(), 10)
    : [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Physician",
    name: doctor.name,
    jobTitle: doctor.title,
    description: doctor.bio,
    url: absoluteUrl(`/doctors/${doctor.id}`),
    image: absoluteUrl(doctor.image),
    medicalSpecialty: doctor.departmentName,
    knowsLanguage: doctor.languages,
    additionalProperty: [
      {
        "@type": "PropertyValue",
        name: "yearsExperience",
        value: doctor.yearsExperience,
      },
    ],
  };

  return (
    <div className="container-page py-10">
      <JsonLd data={jsonLd} />
      <Link
        href="/doctors"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" />
        {t("كل الأطباء")}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-5 pt-5 sm:flex-row">
              <div className="relative size-28 shrink-0 overflow-hidden rounded-2xl bg-muted">
                <Image
                  src={doctor.image}
                  alt={`${t("الأطباء")} — ${doctor.name}`}
                  fill
                  sizes="112px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold">{doctor.name}</h1>
                  <Badge variant="outline">{doctor.departmentName}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {doctor.title}
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>
                    {t("خبرة {n} سنوات", { n: doctor.yearsExperience })}
                  </span>
                </div>
                <p className="mt-4 text-sm leading-8 text-muted-foreground">
                  {doctor.bio}
                </p>
                <div className="mt-4 rounded-xl bg-muted/50 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Languages className="size-4 text-primary" />
                    {t("اللغات")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {doctor.languages.map((language) => (
                      <Badge key={language} variant="secondary">
                        {language}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {doctor.sessionTypes.map((type) => (
                    <Badge key={type} variant="secondary">
                      {localizeSessionType(locale, type)}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 pt-5">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <GraduationCap className="size-5 text-primary" />
                {t("الخدمات المتاحة")}
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {doctor.services.map((service) => (
                  <Link
                    key={service.id}
                    href={`/book?doctor=${doctor.id}&service=${service.id}`}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-border p-3 transition-colors hover:border-primary/30 hover:bg-muted/40"
                  >
                    <div>
                      <p className="text-sm font-semibold">{service.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {service.durationMin} {t("دقيقة")}
                        {service.nextSlot
                          ? ` · ${service.nextSlot.label}`
                          : ""}
                      </p>
                    </div>
                    <ArrowLeft className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 pt-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <CalendarClock className="size-5 text-primary" />
                  {t("أقرب الأوقات")}
                </h2>
                <Badge className="bg-success/10 text-success hover:bg-success/10">
                  {primaryService ? primaryService.name : t("الخدمة")}
                </Badge>
              </div>
              {availability.length === 0 ? (
                <p className="text-sm leading-7 text-muted-foreground">
                  {t(
                    "لا توجد أوقات متاحة خلال الأيام القادمة. جرّب طبيبًا آخر أو تواصل مع فريق الرعاية.",
                  )}
                </p>
              ) : (
                <div className="space-y-3">
                  {availability.slice(0, 5).map((day) => {
                    const slots = day.slots
                      .filter((slot) => slot.available)
                      .slice(0, 6);
                    if (slots.length === 0) return null;
                    return (
                      <div key={day.date}>
                        <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                          {formatDateAr(
                            clinicDateToUtc(day.date).toISOString(),
                            { weekday: "long", day: "numeric", month: "long" },
                            locale,
                          )}
                        </p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {slots.map((slot) => (
                            <Link
                              key={slot.startAt}
                              href={`/book?doctor=${doctor.id}&service=${primaryService?.id ?? ""}&slot=${encodeURIComponent(slot.startAt)}`}
                              className="rounded-lg border border-border px-2 py-2 text-center text-[11px] font-semibold text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary"
                            >
                              {slot.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <Button asChild className="w-full">
                <Link
                  href={`/book?doctor=${doctor.id}${primaryService ? `&service=${primaryService.id}` : ""}`}
                >
                  {t("احجز مع {name}", { name: doctor.name })}
                </Link>
              </Button>
            </CardContent>
          </Card>
          <div className="flex items-start gap-2 rounded-xl border border-border bg-card p-3 text-xs leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            <p>
              {t(
                "خصوصية تامة. لا يظهر سبب الزيارة إلا للطبيب المعني، والإلغاء متاح حتى 24 ساعة قبل الموعد.",
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
