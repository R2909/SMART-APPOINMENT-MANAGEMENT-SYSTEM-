import "server-only";

import type {
  AvailabilityDay,
  DoctorWithDepartment,
  Service,
  TimeSlot,
} from "@/lib/domain/types";
import type { Locale } from "@/lib/i18n/config";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { getAvailability } from "@/lib/services/availability";
import {
  getDoctor,
  listDoctorServiceLinks,
  listDoctors,
  listServices,
} from "@/lib/services/catalog";
import { getDoctorPublicDetails } from "@/lib/services/queries";
import {
  CLINIC_TIMEZONE,
  addDaysKey,
  clinicDateToUtc,
  formatDateAr,
  formatShortDate,
  intlLocale,
  todayKey,
} from "@/lib/time";

const DEFAULT_CALENDAR_DAYS = 14;
const DOCTOR_AVAILABILITY_DAYS = 10;

export interface BookingCalendarDay {
  date: string;
  label: string;
  short: string;
  weekday: string;
}

export interface BookingWizardData {
  services: Service[];
  doctors: DoctorWithDepartment[];
  links: { doctorId: string; serviceId: string }[];
  days: BookingCalendarDay[];
}

export interface DoctorBookingService extends Service {
  nextSlot?: TimeSlot;
}

export interface DoctorBookingContext extends DoctorWithDepartment {
  services: DoctorBookingService[];
  availability: AvailabilityDay[];
  primaryService: DoctorBookingService | null;
}

/**
 * Facade over the booking flow's read model.
 *
 * Pages should depend on this single entry point instead of importing catalog,
 * availability, locale-data and time helpers directly. Keeping the orchestration
 * here makes the page-level contract stable if the underlying services move to
 * another backend.
 */
export const bookingFlowFacade = {
  /**
   * Everything the booking wizard needs: localized active catalog, doctor/service
   * links, and the clinic-localized calendar strip starting today.
   */
  async getBookingWizardData(
    locale: Locale,
    calendarDays: number = DEFAULT_CALENDAR_DAYS,
  ): Promise<BookingWizardData> {
    const [rawServices, rawDoctors, links] = await Promise.all([
      listServices(),
      listDoctors(),
      listDoctorServiceLinks(),
    ]);

    const services = rawServices.map((service) =>
      localizeService(service, locale),
    );
    const doctors = rawDoctors.map((doctor) => ({
      ...localizeDoctor(doctor, locale),
      departmentName: localizeDepartmentName(doctor.departmentId, locale),
    }));

    const dayCount = Number.isFinite(calendarDays)
      ? Math.max(0, Math.trunc(calendarDays))
      : DEFAULT_CALENDAR_DAYS;
    const today = todayKey();
    const days: BookingCalendarDay[] = Array.from(
      { length: dayCount },
      (_, index) => {
        const date = addDaysKey(today, index);
        const iso = clinicDateToUtc(date).toISOString();
        return {
          date,
          label: formatDateAr(
            iso,
            { weekday: "long", day: "numeric", month: "long" },
            locale,
          ),
          short: formatShortDate(iso, locale),
          weekday: new Intl.DateTimeFormat(intlLocale(locale), {
            timeZone: CLINIC_TIMEZONE,
            weekday: "long",
          }).format(new Date(iso)),
        };
      },
    );

    return { services, doctors, links, days };
  },

  /**
   * Public doctor profile plus booking availability for the primary offered
   * service. Returns `undefined` for unknown or deactivated doctors so callers
   * can map directly to `notFound()`. Never returns patient data: availability
   * comes from time-only busy ranges via the public availability service.
   */
  async getDoctorBookingContext(
    doctorId: string,
    locale: Locale,
  ): Promise<DoctorBookingContext | undefined> {
    const [rawDoctor, details] = await Promise.all([
      getDoctor(doctorId),
      getDoctorPublicDetails(doctorId, locale),
    ]);
    if (!rawDoctor || !rawDoctor.isActive || !details) return undefined;

    const primaryService = details.services[0] ?? null;
    const availability = primaryService
      ? await getAvailability(
          details.id,
          primaryService.id,
          todayKey(),
          DOCTOR_AVAILABILITY_DAYS,
        )
      : [];

    return {
      ...details,
      services: details.services,
      availability,
      primaryService,
    };
  },
};

export async function getBookingWizardData(
  locale: Locale,
  calendarDays?: number,
): Promise<BookingWizardData> {
  return bookingFlowFacade.getBookingWizardData(locale, calendarDays);
}

export async function getDoctorBookingContext(
  doctorId: string,
  locale: Locale,
): Promise<DoctorBookingContext | undefined> {
  return bookingFlowFacade.getDoctorBookingContext(doctorId, locale);
}
