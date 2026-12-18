import type { Locale } from "@/lib/i18n/config";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { translate } from "@/lib/i18n/messages";
import type { CatalogRepository } from "@/lib/repositories/ports";

/**
 * Builds the localized centre context injected into provider prompts.
 * Doctors, services, and policies come only from the catalog repository so the
 * model cannot invent availability or policies.
 */
export async function buildContext(
  locale: Locale,
  catalog: CatalogRepository,
): Promise<string> {
  const doctors = (await catalog.listDoctors())
    .slice(0, 6)
    .map((rawDoctor) => {
      const doctor = localizeDoctor(rawDoctor, locale);
      const department = localizeDepartmentName(
        rawDoctor.departmentId,
        locale,
      );
      const session = rawDoctor.sessionTypes.includes("online")
        ? translate(locale, "حضوري/عن بعد")
        : translate(locale, "حضوري");
      return `- ${doctor.name} (${doctor.title}) — ${department} — ${session}`;
    })
    .join("\n");

  const services = (await catalog.listServices())
    .map((rawService) => {
      const service = localizeService(rawService, locale);
      return `- ${service.name} (${rawService.durationMin} ${translate(locale, "دقيقة")})`;
    })
    .join("\n");

  return `${translate(locale, "الأطباء المتاحون:")}\n${doctors}\n\n${translate(locale, "الخدمات")}:\n${services}\n\n${translate(locale, "سياسة الإلغاء: حتى 24 ساعة قبل الموعد. الحجز يحتاج موافقة الإدارة.")}`;
}
