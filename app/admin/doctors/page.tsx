import type { Metadata } from "next";
import Image from "next/image";

import { ToggleActiveButton } from "@/components/admin/toggle-active-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { listDoctors } from "@/lib/services/catalog";
import { localizeDepartmentName, localizeDoctor } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الأطباء") };
}

export default async function AdminDoctorsPage() {
  const { locale, t } = await getI18n();
  const doctors = await listDoctors({ includeInactive: true });

  return (
    <div>
      <PageHeader
        eyebrow={t("الفريق")}
        title={t("الأطباء")}
        description={t(
          "فعّل أو عطّل الأطباء. التعطيل يمنع ظهورهم للحجز الجديد.",
        )}
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {doctors.map((rawDoctor) => {
          const doctor = localizeDoctor(rawDoctor, locale);
          return (
            <Card key={doctor.id}>
              <CardContent className="flex items-center gap-3 pt-4">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-muted">
                  <Image
                    src={doctor.image}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{doctor.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {doctor.title} ·{" "}
                    {localizeDepartmentName(doctor.departmentId, locale)}
                  </p>
                  <div className="mt-1 flex gap-1.5">
                    <Badge variant={doctor.isActive ? "default" : "secondary"}>
                      {doctor.isActive ? t("نشط") : t("معطّل")}
                    </Badge>
                    <Badge variant="outline">
                      {doctor.sessionTypes.includes("online")
                        ? t("حضوري/عن بعد")
                        : t("حضوري")}
                    </Badge>
                  </div>
                </div>
                <ToggleActiveButton
                  id={doctor.id}
                  isActive={doctor.isActive}
                  kind="doctor"
                />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
