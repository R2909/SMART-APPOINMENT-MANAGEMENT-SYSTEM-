import "server-only";

import { AppointmentsReport } from "@/lib/reports/appointments-report";
import { CatalogReport } from "@/lib/reports/catalog-report";
import { OutboxReport } from "@/lib/reports/outbox-report";
import type { ReportGenerator } from "@/lib/reports/report-template";

export const REPORT_KINDS = ["appointments", "outbox", "catalog"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export function isReportKind(value: string): value is ReportKind {
  return (REPORT_KINDS as readonly string[]).includes(value);
}

/** Resolves a report kind to a fresh stateless template instance. */
export function getReportTemplate(kind: ReportKind): ReportGenerator {
  switch (kind) {
    case "appointments":
      return new AppointmentsReport();
    case "outbox":
      return new OutboxReport();
    case "catalog":
      return new CatalogReport();
  }
}
