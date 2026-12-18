import { getSession } from "@/lib/auth/session";
import {
  sanitizeReportFilename,
  type ReportFilters,
} from "@/lib/reports/report-template";
import { generateAdminReport } from "@/lib/services/reports";

/**
 * Admin CSV reports.
 *
 * GET /api/admin/reports/:report?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   200 text/csv; charset=utf-8 (attachment, BOM, CSRF-safe nosniff, no-store)
 *   400 { error: "INVALID_INPUT" }
 *   401 { error: "UNAUTHENTICATED" }
 *   403 { error: "FORBIDDEN" }
 *   404 { error: "NOT_FOUND" }
 *   500 { error: "INTERNAL" }
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ report: string }>;
};

function statusForErrorCode(code: string): number {
  switch (code) {
    case "UNAUTHENTICATED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "INVALID_INPUT":
      return 400;
    case "NOT_FOUND":
      return 404;
    default:
      return 500;
  }
}

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { report } = await context.params;
  const url = new URL(request.url);
  const filters: ReportFilters = {};
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (from !== null) filters.from = from;
  if (to !== null) filters.to = to;

  const actor = await getSession();
  const result = await generateAdminReport(report, filters, actor);
  if (!result.ok) {
    return Response.json(
      { error: result.error.code },
      { status: statusForErrorCode(result.error.code) },
    );
  }

  const { csv, filename } = result.data;
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeReportFilename(filename)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
