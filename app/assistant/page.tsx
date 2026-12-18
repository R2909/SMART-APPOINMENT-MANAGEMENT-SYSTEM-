import type { Metadata } from "next";

import { ChatPanel } from "@/components/ai/chat-panel";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/lib/i18n/server";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return buildPageMetadata({
    title: t("المساعد الذكي"),
    description: t(
      "اسأل عن الخدمات أو خطوات الحجز. المساعد يرشدك فقط، ولا يقدم تشخيصًا أو علاجًا.",
    ),
    path: "/assistant",
    locale,
  });
}

export default async function AssistantPage() {
  const { t } = await getI18n();
  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow={t("إرشاد ذكي")}
        title={t("مساعد سكينة")}
        description={t(
          "اسأل عن الخدمات أو خطوات الحجز. المساعد يرشدك فقط، ولا يقدم تشخيصًا أو علاجًا.",
        )}
      />
      <ChatPanel />
    </div>
  );
}
