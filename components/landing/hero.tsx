import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck2,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Doctor } from "@/lib/domain/types";
import { getI18n } from "@/lib/i18n/server";

export async function Hero({
  featuredDoctor,
}: {
  featuredDoctor: Doctor | null;
}) {
  const { t } = await getI18n();
  const doctor = featuredDoctor;

  return (
    <section className="relative overflow-hidden border-b border-border">
      <div className="absolute inset-0">
        <Image
          src="/images/hero.jpg"
          alt={t("مساحة آمنة للرعاية النفسية")}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-background via-background/90 to-background/40" />
      </div>
      <div className="container-page relative grid min-h-[620px] items-center gap-10 py-16 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="max-w-xl">
          <Badge
            variant="outline"
            className="mb-5 gap-1.5 border-primary/20 bg-background/80 px-3 py-1.5 text-primary backdrop-blur"
          >
            <Sparkles className="size-3.5" />
            {t("مساحة آمنة للرعاية النفسية")}
          </Badge>
          <h1 className="text-4xl font-bold leading-[1.2] tracking-tight sm:text-5xl">
            {t("ابدأ رحلتك نحو")}{" "}
            <span className="text-primary">{t("راحة أكبر")}</span>{" "}
            <br />
            {t("بخطوة واضحة وهادئة.")}
          </h1>
          <p className="mt-5 max-w-lg text-base leading-8 text-muted-foreground">
            {t(
              "احجز مع أخصائي نفسي مناسب، حضوريًا أو عن بعد. أوقات واضحة، خصوصية تامة، وإمكانية الإلغاء حتى 24 ساعة قبل الموعد.",
            )}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 px-5 text-sm">
              <Link href="/book">
                {t("احجز موعدك الآن")}
                <ArrowLeft className="size-4 ltr:rotate-180" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-11 px-5 text-sm"
            >
              <Link href="/doctors">{t("تعرّف على الأطباء")}</Link>
            </Button>
          </div>
          <dl className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-border pt-6">
            {[
              ["+6", t("أخصائيين")],
              ["8", t("خدمات")],
              ["14", t("يومًا متاحًا")],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="text-2xl font-bold text-foreground">{value}</dt>
                <dd className="text-xs text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative hidden justify-end lg:flex">
          <Card className="w-[340px] border-border/70 bg-background/90 shadow-xl backdrop-blur">
            <CardContent className="space-y-4 pt-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-success/10 text-success">
                    <CalendarCheck2 className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">
                      {t("أقرب موعد متاح")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("اليوم")} · 04:30 PM
                    </p>
                  </div>
                </div>
                <Badge className="bg-success/10 text-success hover:bg-success/10">
                  {t("متاح")}
                </Badge>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <div className="flex items-center gap-3">
                  <Image
                    src={doctor?.image ?? "/images/doctor-1.jpg"}
                    alt=""
                    width={44}
                    height={44}
                    className="size-11 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-sm font-semibold">
                      {doctor?.name ?? t("الأطباء")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {doctor?.title ?? t("استشارية الطب النفسي")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs text-warning">
                  <Star className="size-3.5 fill-current" />
                  4.9 · {t("خبرة {n} سنوات", { n: 9 })}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {["09:00", "11:30", "16:30"].map((time, index) => (
                  <span
                    key={time}
                    className={
                      index === 1
                        ? "rounded-lg bg-primary px-2 py-2 text-center text-[11px] font-semibold text-primary-foreground"
                        : "rounded-lg border border-border px-2 py-2 text-center text-[11px] font-medium text-muted-foreground"
                    }
                  >
                    {time}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-primary/5 p-2.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="size-4 text-primary" />
                {t("تأكيد بعد مراجعة الإدارة · خصوصية تامة")}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
