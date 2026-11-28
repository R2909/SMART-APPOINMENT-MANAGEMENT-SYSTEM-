import Image from "next/image";
import Link from "next/link";
import { CalendarClock, Languages, MapPin, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Doctor } from "@/lib/domain/types";
import { getI18n } from "@/lib/i18n/server";
import { localizeDoctor, localizeDepartmentName } from "@/lib/i18n/data";

export async function DoctorCard({
  doctor,
  departmentName,
  nextSlot,
}: {
  doctor: Doctor;
  departmentName?: string;
  nextSlot?: string;
}) {
  const { locale, t } = await getI18n();
  const localized = localizeDoctor(doctor, locale);
  const localizedDepartment = localizeDepartmentName(
    doctor.departmentId,
    locale,
  );

  return (
    <Card className="group overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <Image
          src={doctor.image}
          alt={`${t("الأطباء")} — ${localized.name}`}
          fill
          sizes="(max-width: 768px) 100vw, 33vw"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" />
        <div className="absolute bottom-3 start-3 flex flex-wrap gap-1.5">
          {doctor.sessionTypes.includes("in_person") ? (
            <Badge className="bg-white/90 text-foreground hover:bg-white/90">
              {t("حضوري")}
            </Badge>
          ) : null}
          {doctor.sessionTypes.includes("online") ? (
            <Badge className="bg-white/90 text-foreground hover:bg-white/90">
              {t("عن بعد")}
            </Badge>
          ) : null}
        </div>
      </div>
      <CardContent className="space-y-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">{localized.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {localized.title}
              {localizedDepartment ? ` · ${localizedDepartment}` : ""}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-1 text-xs font-semibold text-warning">
            <Star className="size-3 fill-current" aria-hidden="true" />
            {(4.6 + (doctor.yearsExperience % 3) / 10).toFixed(1)}
          </span>
        </div>
        <p className="line-clamp-2 min-h-10 text-xs leading-6 text-muted-foreground">
          {localized.bio}
        </p>
        <div className="rounded-xl bg-muted/50 p-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
            <Languages className="size-3.5 text-primary" />
            {t("يتحدث")}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {localized.languages.map((language) => (
              <Badge
                key={language}
                variant="secondary"
                className="px-2 py-0.5 text-[10px] font-medium"
              >
                {language}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" />
            {t("خبرة {n} سنوات", { n: doctor.yearsExperience })}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-border pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5 text-success" />
            {nextSlot ?? t("تحقق من الأوقات")}
          </span>
          <Button asChild size="sm">
            <Link href={`/doctors/${doctor.id}`}>{t("احجز معه")}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
