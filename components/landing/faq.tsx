import { ChevronDown } from "lucide-react";

import { getI18n } from "@/lib/i18n/server";

export async function Faq() {
  const { t } = await getI18n();
  const faqs = [
    {
      q: t("هل الحجز مؤكد فورًا؟"),
      a: t(
        "ندقق الطلب أولًا للتأكد من توفر الطبيب ومناسبة الخدمة، ثم يصبح الموعد مؤكدًا. سترى الحالة بوضوح في صفحة مواعيدي.",
      ),
    },
    {
      q: t("هل يمكنني الحجز كضيف؟"),
      a: t(
        "نعم. يمكنك المتابعة كضيف وحجز موعد برقم جوال وبريد. لاحقًا يمكنك إنشاء حساب لمتابعة مواعيدك بسهولة.",
      ),
    },
    {
      q: t("ما سياسة الإلغاء؟"),
      a: t(
        "يمكنك إلغاء الموعد حتى 24 ساعة قبل بدايته. بعد ذلك يمكنك التواصل مع فريق الرعاية لطلب المساعدة.",
      ),
    },
    {
      q: t("هل المساعد الذكي يقدم تشخيصًا؟"),
      a: t(
        "لا. المساعد يساعدك في اختيار الخدمة أو الطبيب وشرح خطوات الحجز فقط. إذا ظهرت مؤشرات خطر، يعرض أرقام الطوارئ فورًا.",
      ),
    },
  ];

  return (
    <section className="container-page py-16">
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-xs font-semibold text-primary">
            {t("أسئلة شائعة")}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">
            {t("كل ما تحتاج معرفته قبل الحجز")}
          </h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {t(
              "إذا لم تجد إجابتك، جرّب المساعد الذكي أو تواصل مع فريق الرعاية.",
            )}
          </p>
        </div>
        <div className="space-y-2">
          {faqs.map((faq) => (
            <details
              key={faq.q}
              className="group rounded-xl border border-border bg-card px-4 py-3 open:bg-muted/30"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                {faq.q}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
