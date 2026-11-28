import { CalendarDays, ClipboardList, HeartHandshake } from "lucide-react";

import { getI18n } from "@/lib/i18n/server";

export async function HowItWorks() {
  const { t } = await getI18n();
  const steps = [
    {
      icon: ClipboardList,
      title: t("اختر الخدمة"),
      description: t("حدد ما يشغلك: قلق، اكتئاب، أسرة، أو دعم للأطفال."),
    },
    {
      icon: CalendarDays,
      title: t("اختر الطبيب والوقت"),
      description: t("شاهد الأوقات المتاحة خلال 14 يومًا، حضوريًا أو عن بعد."),
    },
    {
      icon: HeartHandshake,
      title: t("احجز وانتظر التأكيد"),
      description: t("نراجع طلبك ونؤكده، ثم تجد كل التفاصيل في مواعيدي."),
    },
  ];

  return (
    <section className="container-page py-16">
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <p className="text-xs font-semibold text-primary">
          {t("كيف تعمل سكينة؟")}
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          {t("ثلاث خطوات، بلا تعقيد")}
        </h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          {t(
            "صممنا الرحلة لتكون واضحة ومطمئنة من أول ضغطة حتى تأكيد الموعد.",
          )}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <div
              key={step.title}
              className="relative rounded-2xl border border-border bg-card p-6"
            >
              <span className="absolute end-5 top-5 text-4xl font-bold text-muted-foreground/15">
                0{index + 1}
              </span>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-bold">{step.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                {step.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
