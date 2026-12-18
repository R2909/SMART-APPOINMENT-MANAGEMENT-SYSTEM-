import "server-only";

import type { NotificationRecord } from "@/lib/domain/types";
import { getOutbox } from "@/lib/services/queries";
import { dateKey } from "@/lib/time";
import {
  ReportTemplate,
  type NormalizedReportFilters,
  type ReportColumn,
  type ReportRow,
} from "@/lib/reports/report-template";

const COLUMNS: ReportColumn[] = [
  { key: "id", header: "id" },
  { key: "appointment_id", header: "appointment_id" },
  { key: "channel", header: "channel" },
  { key: "template", header: "template" },
  { key: "recipient", header: "recipient" },
  { key: "status", header: "status" },
  { key: "error", header: "error" },
  { key: "created_at", header: "created_at" },
];

export class OutboxReport extends ReportTemplate<NotificationRecord> {
  protected async fetchRows(
    filters: NormalizedReportFilters,
  ): Promise<NotificationRecord[]> {
    const records = await getOutbox();
    return records.filter((record) => {
      const day = dateKey(new Date(record.createdAt));
      return day >= filters.from && day <= filters.to;
    });
  }

  protected columns(): ReportColumn[] {
    return COLUMNS;
  }

  protected mapRow(record: NotificationRecord): ReportRow {
    return {
      id: record.id,
      appointment_id: record.appointmentId,
      channel: record.channel,
      template: record.template,
      recipient: record.recipient,
      status: record.status,
      error: record.error ?? "",
      created_at: record.createdAt,
    };
  }

  protected filename(filters: NormalizedReportFilters): string {
    return `outbox-${filters.from}_${filters.to}.csv`;
  }
}
