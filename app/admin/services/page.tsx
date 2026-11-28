import type { Metadata } from "next";

import { ToggleActiveButton } from "@/components/admin/toggle-active-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { listAllServices } from "@/lib/services/catalog";
import { localizeService } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الخدمات") };
}

export default async function AdminServicesPage() {
  const { locale, t } = await getI18n();
  const services = (await listAllServices()).map((service) =>
    localizeService(service, locale),
  );

  return (
    <div>
      <PageHeader
        eyebrow={t("الكتالوج")}
        title={t("الخدمات")}
        description={t("تحكم في الخدمات المتاحة ومدة كل جلسة.")}
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {services.map((service) => (
          <Card key={service.id}>
            <CardContent className="flex items-center gap-3 pt-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold">{service.name}</p>
                  <Badge variant={service.isActive ? "default" : "secondary"}>
                    {service.isActive ? t("نشطة") : t("معطّلة")}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">
                  {service.description}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t("المدة: {n} دقيقة", { n: service.durationMin })}
                </p>
              </div>
              <ToggleActiveButton
                id={service.id}
                isActive={service.isActive}
                kind="service"
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
