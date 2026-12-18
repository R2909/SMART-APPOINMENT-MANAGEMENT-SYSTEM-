import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  ClipboardCheck,
  Heart,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from "lucide-react";

import { DoctorCard } from "@/components/doctor-card";
import { JsonLd } from "@/components/json-ld";
import { Faq } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { TrustStrip } from "@/components/landing/trust-strip";
import { SectionHeading } from "@/components/section-heading";
import { ServiceCard } from "@/components/service-card";
import { Button } from "@/components/ui/button";
import {
  getDoctor,
  listDepartments,
  listServices,
} from "@/lib/services/catalog";
import { getDoctorsWithNextSlot } from "@/lib/services/queries";
import {
  localizeDepartment,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import {
  absoluteUrl,
  buildPageMetadata,
  getSiteUrl,
  SITE_DESCRIPTIONS,
  SITE_TITLES,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getI18n();
  const meta = buildPageMetadata({
    title: SITE_TITLES[locale],
    description: SITE_DESCRIPTIONS[locale],
    path: "/",
    locale,
  });
  return { ...meta, title: { absolute: SITE_TITLES[locale] } };
}

const serviceIcons = {
  s1: Sparkles,
  s2: HeartHandshake,
  s3: Brain,
  s4: Users,
  s5: Heart,
  s6: ClipboardCheck,
  s7: Video,
  s8: ShieldCheck,
} as const;

export default async function HomePage() {
  const { locale, t } = await getI18n();
  const doctors = (await getDoctorsWithNextSlot(locale)).slice(0, 3);
  const services = (await listServices())
    .slice(0, 4)
    .map((service) => localizeService(service, locale));
  const departments = (await listDepartments())
    .slice(0, 5)
    .map((department) => localizeDepartment(department, locale));
  const featuredRaw = await getDoctor("d1");
  const featuredDoctor = featuredRaw
    ? localizeDoctor(featuredRaw, locale)
    : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MedicalBusiness",
    name: locale === "ar" ? "سكينة" : "Sakina",
    alternateName: locale === "ar" ? "Sakina" : "سكينة",
    url: getSiteUrl(),
    logo: absoluteUrl("/icon.svg"),
    description: SITE_DESCRIPTIONS[locale],
    availableLanguage: ["ar", "en", "tr"],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <Hero featuredDoctor={featuredDoctor} />
      <TrustStrip />
      <section className="container-page py-16">
        <SectionHeading
          eyebrow={t("خدماتنا")}
          title={t("ابدأ من ما تحتاجه الآن")}
          description={t(
            "خدمات نفسية متنوعة، بمدة واضحة، ومسار حجز واحد بسيط.",
          )}
          href="/doctors"
          linkLabel={t("كل الأطباء")}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              title={service.name}
              description={service.description}
              duration={`${service.durationMin} ${t("دقيقة")}`}
              icon={
                serviceIcons[service.id as keyof typeof serviceIcons] ?? Sparkles
              }
              href={`/book?service=${service.id}`}
            />
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {departments.map((department) => (
            <Link
              key={department.id}
              href={`/doctors?department=${department.id}`}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary"
            >
              {department.name}
            </Link>
          ))}
        </div>
      </section>
      <section className="border-y border-border bg-card/50 py-16">
        <div className="container-page">
          <SectionHeading
            eyebrow={t("فريقنا")}
            title={t("أخصائيون تختارهم بثقة")}
            description={t("تعرّف على الطبيب، تخصصه، ولغاته قبل الحجز.")}
            href="/doctors"
            linkLabel={t("عرض الكل")}
          />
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
        </div>
      </section>
      <HowItWorks />
      <Faq />
      <section className="container-page pb-4">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-primary-foreground sm:px-12">
          <div className="absolute -end-16 -top-16 size-64 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="text-sm font-semibold text-primary-foreground/80">
                {t("خطوة واحدة تفصلك")}
              </p>
              <h2 className="mt-1 max-w-xl text-2xl font-bold sm:text-3xl">
                {t("ابدأ اليوم بموعد يشبهك ويراعي خصوصيتك.")}
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-7 text-primary-foreground/80">
                {t(
                  "الحجز يستغرق دقائق، والموافقة تتم بمراجعة فريق الإدارة.",
                )}
              </p>
            </div>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="h-11 px-5 text-sm"
            >
              <Link href="/book">
                {t("احجز موعدك")}
                <ArrowLeft className="size-4 ltr:rotate-180" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
