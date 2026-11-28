import type { Metadata } from "next";

import { ChatPanel } from "@/components/ai/chat-panel";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("المساعد الذكي") };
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
