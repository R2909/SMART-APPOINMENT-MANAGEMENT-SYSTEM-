import "server-only";

import type { AppointmentWithDetails } from "@/lib/domain/types";
import { getAllAppointments } from "@/lib/services/queries";
import { dateKey } from "@/lib/time";
import {
  ReportTemplate,
  type NormalizedReportFilters,
  type ReportColumn,
  type ReportRow,
} from "@/lib/reports/report-template";

const COLUMNS: ReportColumn[] = [
  { key: "id", header: "id" },
  { key: "start_at", header: "start_at" },
  { key: "end_at", header: "end_at" },
  { key: "status", header: "status" },
  { key: "patient_name", header: "patient_name" },
  { key: "doctor_name", header: "doctor_name" },
  { key: "service_name", header: "service_name" },
  { key: "session_type", header: "session_type" },
];

/** Clinic-local calendar day for an appointment's start instant. */
function appointmentClinicDate(appointment: AppointmentWithDetails): string {
  return dateKey(new Date(appointment.startAt));
}

export class AppointmentsReport extends ReportTemplate<AppointmentWithDetails> {
  protected async fetchRows(
    filters: NormalizedReportFilters,
  ): Promise<AppointmentWithDetails[]> {
    const appointments = await getAllAppointments();
    return appointments.filter((appointment) => {
      const day = appointmentClinicDate(appointment);
      return day >= filters.from && day <= filters.to;
    });
  }

  protected columns(): ReportColumn[] {
    return COLUMNS;
  }

  protected mapRow(appointment: AppointmentWithDetails): ReportRow {
    return {
      id: appointment.id,
      start_at: appointment.startAt,
      end_at: appointment.endAt,
      status: appointment.status,
      patient_name: appointment.patientName,
      doctor_name: appointment.doctorName,
      service_name: appointment.serviceName,
      session_type: appointment.sessionType,
    };
  }

  protected filename(filters: NormalizedReportFilters): string {
    return `appointments-${filters.from}_${filters.to}.csv`;
  }
}
