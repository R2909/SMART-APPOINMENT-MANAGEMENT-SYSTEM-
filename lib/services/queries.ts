import "server-only";

import type {
  AdminStats,
  Appointment,
  AppointmentWithDetails,
  AuditEvent,
  DoctorWithDepartment,
  NotificationRecord,
  SessionUser,
  UserAccount,
} from "@/lib/domain/types";
import type { Locale } from "@/lib/i18n/config";
import { getSession } from "@/lib/auth/session";
import { getRepositories } from "@/lib/container";
import {
  getDoctor,
  getDoctorWithDepartment,
  getDoctorServices,
  getService,
  listDoctors,
} from "@/lib/services/catalog";
import {
  formatSlotDay,
  getNextAvailableSlot,
} from "@/lib/services/availability";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { translate } from "@/lib/i18n/messages";
import { isUpcomingAppointment } from "@/lib/services/doctor-appointments";
import { dateKey, formatTime } from "@/lib/time";

export async function enrichAppointment(
  appointment: Appointment,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails> {
  const [rawDoctor, rawService] = await Promise.all([
    getDoctor(appointment.doctorId),
    getService(appointment.serviceId),
  ]);
  const doctor = rawDoctor ? localizeDoctor(rawDoctor, locale) : null;
  const service = rawService ? localizeService(rawService, locale) : null;
  const department = doctor
    ? localizeDepartmentName(doctor.departmentId, locale)
    : "";
  return {
    ...appointment,
    doctorName: doctor?.name ?? translate(locale, "طبيب"),
    doctorImage: doctor?.image ?? "/images/doctor-1.jpg",
    doctorTitle: doctor?.title ?? "",
    serviceName: service?.name ?? translate(locale, "الخدمة"),
    serviceDuration: service?.durationMin ?? 50,
    departmentName: department,
  };
}

function byStartAsc(
  a: AppointmentWithDetails,
  b: AppointmentWithDetails,
): number {
  return new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
}

export async function getPatientAppointments(
  userId: string,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const appointments =
    await getRepositories().appointments.listByPatient(userId);
  const enriched = await Promise.all(
    appointments.map((appointment) => enrichAppointment(appointment, locale)),
  );
  return enriched.sort(byStartAsc);
}

export async function getUpcomingPatientAppointments(
  userId: string,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const now = Date.now();
  const appointments = await getPatientAppointments(userId, locale);
  // Shared rule with the doctor surfaces (Day-1 review): completed/no_show/
  // cancelled rows are never upcoming, even if their start time is ahead.
  return appointments.filter((appointment) =>
    isUpcomingAppointment(appointment, now),
  );
}

export async function getPastPatientAppointments(
  userId: string,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const now = Date.now();
  const appointments = await getPatientAppointments(userId, locale);
  // Complement of the upcoming rule: disjoint lists, nothing appears twice
  // and nothing disappears between them.
  return appointments
    .filter((appointment) => !isUpcomingAppointment(appointment, now))
    .reverse();
}

export async function getAppointmentForUser(
  appointmentId: string,
  user: SessionUser,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails | null> {
  const appointment = await getRepositories().appointments.findById(
    appointmentId,
  );
  if (!appointment) return null;
  const allowed =
    user.role === "admin" ||
    (user.role === "doctor" && appointment.doctorId === user.doctorId) ||
    (user.role === "patient" && appointment.patientId === user.id);
  if (!allowed) return null;
  return enrichAppointment(appointment, locale);
}

export async function getDoctorAppointments(
  doctorId: string,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const appointments =
    await getRepositories().appointments.listByDoctor(doctorId);
  const enriched = await Promise.all(
    appointments.map((appointment) => enrichAppointment(appointment, locale)),
  );
  return enriched.sort(byStartAsc);
}

export async function getTodayDoctorAppointments(
  doctorId: string,
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const today = dateKey();
  const appointments = await getDoctorAppointments(doctorId, locale);
  return appointments.filter(
    (appointment) =>
      dateKey(new Date(appointment.startAt)) === today &&
      appointment.status !== "cancelled",
  );
}

export async function getAllAppointments(
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const appointments = await getRepositories().appointments.listAll();
  const enriched = await Promise.all(
    appointments.map((appointment) => enrichAppointment(appointment, locale)),
  );
  return enriched.sort(
    (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
  );
}

export async function getPendingAppointments(
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const appointments = await getAllAppointments(locale);
  return appointments.filter(
    (appointment) => appointment.status === "pending",
  );
}

export async function getTodayAppointments(
  locale: Locale = "ar",
): Promise<AppointmentWithDetails[]> {
  const today = dateKey();
  const appointments = await getAllAppointments(locale);
  return appointments.filter(
    (appointment) =>
      dateKey(new Date(appointment.startAt)) === today &&
      appointment.status !== "cancelled",
  );
}

export async function getAdminStats(): Promise<AdminStats> {
  const repos = getRepositories();
  const today = dateKey();
  const [appointments, doctors, services, notifications] = await Promise.all([
    repos.appointments.listAll(),
    repos.catalog.listDoctors(),
    repos.catalog.listServices(),
    repos.notifications.list(),
  ]);
  const todayAppointments = appointments.filter(
    (appointment) => dateKey(new Date(appointment.startAt)) === today,
  );
  return {
    today: todayAppointments.length,
    pending: appointments.filter((item) => item.status === "pending").length,
    confirmed: appointments.filter((item) => item.status === "confirmed")
      .length,
    cancelled: appointments.filter((item) => item.status === "cancelled")
      .length,
    completed: appointments.filter((item) => item.status === "completed")
      .length,
    doctors: doctors.length,
    services: services.length,
    outbox: notifications.length,
  };
}

export async function getOutbox(): Promise<NotificationRecord[]> {
  return getRepositories().notifications.list();
}

export async function getAudit(): Promise<AuditEvent[]> {
  return getRepositories().audit.list();
}

export async function getUsers(): Promise<UserAccount[]> {
  return getRepositories().users.list();
}

export async function getDoctorsWithNextSlot(
  locale: Locale = "ar",
): Promise<DoctorWithDepartment[]> {
  const doctors = await listDoctors();
  return Promise.all(
    doctors.map(async (rawDoctor) => {
      const doctor = localizeDoctor(rawDoctor, locale);
      const services = await getDoctorServices(doctor.id);
      const slot = services[0]
        ? await getNextAvailableSlot(doctor.id, services[0].id)
        : undefined;
      return {
        ...doctor,
        departmentName: localizeDepartmentName(rawDoctor.departmentId, locale),
        nextSlot: slot
          ? `${formatSlotDay(slot.startAt, locale)} · ${formatTime(slot.startAt)}`
          : locale === "ar"
            ? "لا توجد أوقات قريبة"
            : locale === "tr"
              ? "Yakın saat yok"
              : "No nearby times",
      };
    }),
  );
}

export async function getDoctorPublicDetails(
  doctorId: string,
  locale: Locale = "ar",
) {
  const rawDoctor = await getDoctorWithDepartment(doctorId);
  if (!rawDoctor) return null;
  const doctor = {
    ...localizeDoctor(rawDoctor, locale),
    departmentName: localizeDepartmentName(rawDoctor.departmentId, locale),
  };
  const services = (await getDoctorServices(doctorId)).map((service) =>
    localizeService(service, locale),
  );
  return {
    ...doctor,
    services: await Promise.all(
      services.map(async (service) => ({
        ...service,
        nextSlot: await getNextAvailableSlot(doctorId, service.id),
      })),
    ),
  };
}

export async function getPendingCount(): Promise<number> {
  const appointments = await getRepositories().appointments.listAll();
  return appointments.filter((item) => item.status === "pending").length;
}

/* ------------------------------------------------------------------ */
/* Brief-compatible read models / aliases                              */
/* ------------------------------------------------------------------ */

export async function getCurrentUser(): Promise<SessionUser | null> {
  return getSession();
}

export async function getAppointmentForCurrentUser(
  appointmentId: string,
): Promise<AppointmentWithDetails | null> {
  const user = await getSession();
  if (!user) return null;
  return getAppointmentForUser(appointmentId, user);
}

export async function getAdminDashboard(): Promise<AdminStats> {
  return getAdminStats();
}

export async function listOutbox(
  limit = 100,
): Promise<NotificationRecord[]> {
  const notifications = await getOutbox();
  return notifications.slice(0, limit);
}

export async function listUsers(): Promise<UserAccount[]> {
  return getUsers();
}

export async function listAuditEvents(
  appointmentId?: string,
): Promise<AuditEvent[]> {
  return getRepositories().audit.list(appointmentId);
}

export async function getDoctorRules(doctorId: string) {
  const rules = await getRepositories().availability.listRules(doctorId);
  return rules.sort(
    (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
  );
}

export async function getDoctorExceptions(doctorId: string) {
  const exceptions =
    await getRepositories().availability.listExceptions(doctorId);
  return exceptions.sort((a, b) => a.date.localeCompare(b.date));
}
