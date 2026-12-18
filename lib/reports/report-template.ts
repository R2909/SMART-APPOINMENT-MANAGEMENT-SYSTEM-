import "server-only";

import { addDaysKey, todayKey } from "@/lib/time";

export const DEFAULT_REPORT_RANGE_DAYS = 30;
export const REPORT_CONTENT_TYPE = "text/csv; charset=utf-8" as const;
export const CSV_LINE_BREAK = "\r\n";

export interface ReportFilters {
  /** Inclusive clinic-local start date (`YYYY-MM-DD`). Defaults to 30 days before `to`. */
  from?: string;
  /** Inclusive clinic-local end date (`YYYY-MM-DD`). Defaults to today in the clinic timezone. */
  to?: string;
}

export interface NormalizedReportFilters {
  from: string;
  to: string;
}

export interface ReportColumn {
  key: string;
  header: string;
}

export type ReportCell = string | number | null | undefined;
export type ReportRow = Record<string, ReportCell>;

export interface GeneratedReport {
  filename: string;
  csv: string;
  rowCount: number;
  contentType: typeof REPORT_CONTENT_TYPE;
}

export interface ReportGenerator {
  generate(filters?: ReportFilters): Promise<GeneratedReport>;
}

/** Thrown by {@link normalizeReportFilters} for malformed or inverted ranges. */
export class InvalidReportFiltersError extends Error {
  readonly code = "INVALID_INPUT";

  constructor(message: string) {
    super(message);
    this.name = "InvalidReportFiltersError";
  }
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function readDateFilter(
  value: unknown,
  field: "from" | "to",
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new InvalidReportFiltersError(`${field}_invalid`);
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!isValidDateKey(trimmed)) {
    throw new InvalidReportFiltersError(`${field}_invalid`);
  }
  return trimmed;
}

/**
 * Validates and resolves report filters against the clinic calendar.
 *
 * Both bounds are inclusive `YYYY-MM-DD` dates in the clinic timezone. Missing
 * bounds resolve to the last 30 days ending today (`to` defaults to today and
 * `from` defaults to 29 days before `to`). Empty strings count as omitted so
 * `?from=&to=` behaves like no filters. Inverted or impossible dates throw
 * {@link InvalidReportFiltersError}; callers map that to `INVALID_INPUT`.
 */
export function normalizeReportFilters(
  filters: ReportFilters = {},
  today: string = todayKey(),
): NormalizedReportFilters {
  if (typeof filters !== "object" || filters === null) {
    throw new InvalidReportFiltersError("filters_invalid");
  }
  if (!isValidDateKey(today)) {
    throw new InvalidReportFiltersError("today_invalid");
  }

  const fromInput = readDateFilter(filters.from, "from");
  const toInput = readDateFilter(filters.to, "to");
  const to = toInput ?? today;
  const from = fromInput ?? addDaysKey(to, -(DEFAULT_REPORT_RANGE_DAYS - 1));

  if (from > to) {
    throw new InvalidReportFiltersError("from_after_to");
  }

  return { from, to };
}

const FORMULA_TRIGGER = /^[\t\r\n ]*[=+\-@]/;

/**
 * Guards spreadsheet formula injection. String cells beginning with `=`, `+`,
 * `-`, or `@` (ignoring leading whitespace) are prefixed with an apostrophe so
 * spreadsheet applications treat them as text.
 *
 * Decision: values typed as `number` are emitted as-is, so a genuine negative
 * numeric measurement (e.g. `-5`) is not mangled. A *string* such as `"-5"` is
 * indistinguishable from user input and therefore receives the guard.
 */
export function sanitizeCsvCell(value: ReportCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const raw = String(value);
  return FORMULA_TRIGGER.test(raw) ? `'${raw}` : raw;
}

/** RFC 4180 quoting around a formula-guarded cell. */
export function escapeCsvCell(value: ReportCell): string {
  const safe = sanitizeCsvCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Formats mapped rows as UTF-8 CSV with BOM, header row, and CRLF endings. */
export function formatReportCsv(
  columns: ReportColumn[],
  rows: ReportRow[],
): string {
  const header = columns.map((column) => escapeCsvCell(column.header));
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      columns.map((column) => escapeCsvCell(row[column.key])).join(","),
    );
  }
  return `\uFEFF${lines.join(CSV_LINE_BREAK)}${CSV_LINE_BREAK}`;
}

/** Keeps generated filenames to a single safe header-token segment. */
export function sanitizeReportFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^\.+/, "");
  if (!cleaned) return "report.csv";
  return /\.csv$/i.test(cleaned) ? cleaned : `${cleaned}.csv`;
}

/**
 * Template Method for admin CSV reports.
 *
 * The algorithm — validate/normalize filters, fetch rows, resolve columns, map
 * each row, guard/escape/format the CSV, derive the filename — is fixed here.
 * Subclasses only supply the four hooks below; they cannot reorder or skip the
 * invariant steps (date validation, BOM, header, quoting, injection guard).
 */
export abstract class ReportTemplate<TRow> {
  protected abstract fetchRows(
    filters: NormalizedReportFilters,
  ): Promise<TRow[]>;

  protected abstract columns(): ReportColumn[];

  protected abstract mapRow(row: TRow): ReportRow;

  protected filename(filters: NormalizedReportFilters): string {
    return `report-${filters.from}_${filters.to}.csv`;
  }

  async generate(filters: ReportFilters = {}): Promise<GeneratedReport> {
    const normalized = normalizeReportFilters(filters);
    const rows = await this.fetchRows(normalized);
    const columns = this.columns();
    const mappedRows = rows.map((row) => this.mapRow(row));
    const filename = sanitizeReportFilename(this.filename(normalized));
    const csv = formatReportCsv(columns, mappedRows);

    return {
      filename,
      csv,
      rowCount: mappedRows.length,
      contentType: REPORT_CONTENT_TYPE,
    };
  }
}
