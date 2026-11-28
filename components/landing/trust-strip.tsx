import { Clock3, LockKeyhole, Stethoscope, UserRoundCheck } from "lucide-react";

import { getI18n } from "@/lib/i18n/server";

export async function TrustStrip() {
  const { t } = await getI18n();
  const items = [
    {
      icon: UserRoundCheck,
      title: t("أخصائيون معتمدون"),
      description: t("فريق مؤهل في الصحة النفسية."),
    },
    {
      icon: LockKeyhole,
      title: t("خصوصية تامة"),
      description: t("بياناتك لا تظهر إلا لمن يحتاجها."),
    },
    {
      icon: Clock3,
      title: t("إلغاء حتى 24 ساعة"),
      description: t("مرونة تحترم وقتك ووقت الطبيب."),
    },
    {
      icon: Stethoscope,
      title: t("حضوري أو عن بعد"),
      description: t("اختر ما يناسبك."),
    },
  ];

  return (
    <section className="border-y border-border bg-card/60">
      <div className="container-page grid gap-4 py-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="mt-0.5 text-xs leading-6 text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
