import "server-only";

import { fail, ok, ERROR_MESSAGES, type ActionResult } from "@/lib/contracts/action-result";
import type { SessionUser } from "@/lib/domain/types";
import {
  REPORT_KINDS,
  getReportTemplate,
  isReportKind,
  type ReportKind,
} from "@/lib/reports/registry";
import {
  InvalidReportFiltersError,
  type GeneratedReport,
  type ReportFilters,
} from "@/lib/reports/report-template";

export { REPORT_KINDS };
export type { GeneratedReport, ReportFilters, ReportKind };

/**
 * Generates a CSV report for an admin actor.
 *
 * Authorization happens before report dispatch and filter validation so callers
 * cannot probe which report kinds or dates exist without admin access. Template
 * errors (including invalid date ranges) map to `ActionResult` codes with no raw
 * database or stack details.
 */
export async function generateAdminReport(
  kind: string,
  filters: ReportFilters,
  actor: SessionUser | null,
): Promise<ActionResult<GeneratedReport>> {
  if (!actor) {
    return fail("UNAUTHENTICATED", ERROR_MESSAGES.UNAUTHENTICATED);
  }
  if (actor.role !== "admin") {
    return fail("FORBIDDEN", ERROR_MESSAGES.FORBIDDEN);
  }
  if (!isReportKind(kind)) {
    return fail("NOT_FOUND", ERROR_MESSAGES.NOT_FOUND);
  }

  try {
    const report = await getReportTemplate(kind).generate(filters ?? {});
    return ok(report);
  } catch (error) {
    if (error instanceof InvalidReportFiltersError) {
      return fail("INVALID_INPUT", ERROR_MESSAGES.INVALID_INPUT);
    }
    // Server-side signal only; never expose raw DB/provider messages.
    console.error(
      "[reports] generation failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return fail("INTERNAL", ERROR_MESSAGES.INTERNAL);
  }
}
