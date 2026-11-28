import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock3, MapPin, Video } from "lucide-react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { AppointmentWithDetails } from "@/lib/domain/types";
import {
  localizeDoctorDepartmentName,
  localizeDoctorName,
  localizeServiceName,
  localizeSessionType,
} from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import {
  formatDateAr,
  formatTime,
  formatSecondaryTime,
} from "@/lib/time";

export async function AppointmentCard({
  appointment,
}: {
  appointment: AppointmentWithDetails;
}) {
  const { locale, t } = await getI18n();
  const secondary = formatSecondaryTime(appointment.startAt);
  const primary = formatTime(appointment.startAt);

  return (
    <Card className="overflow-hidden">
      <CardContent className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-center">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-muted">
          <Image
            src={appointment.doctorImage}
            alt=""
            fill
            sizes="64px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold">
              {localizeDoctorName(appointment.doctorId, locale)}
            </h3>
            <StatusBadge status={appointment.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {localizeServiceName(appointment.serviceId, locale)} ·{" "}
            {localizeDoctorDepartmentName(appointment.doctorId, locale)}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" />
              {formatDateAr(appointment.startAt, {}, locale)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="size-3.5" />
              {primary} {t("بتوقيت مكة المكرمة")}
              {secondary !== primary ? (
                <span className="text-[10px] opacity-70">
                  ({secondary} {t("بتوقيت تركيا")})
                </span>
              ) : null}
            </span>
            <span className="inline-flex items-center gap-1">
              {appointment.sessionType === "online" ? (
                <Video className="size-3.5" />
              ) : (
                <MapPin className="size-3.5" />
              )}
              {localizeSessionType(locale, appointment.sessionType)}
            </span>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/appointments/${appointment.id}`}>
            {t("التفاصيل")}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
