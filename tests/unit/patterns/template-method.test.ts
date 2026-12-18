import { describe, expect, it } from "vitest";

import {
  InvalidReportFiltersError,
  ReportTemplate,
  escapeCsvCell,
  formatReportCsv,
  normalizeReportFilters,
  sanitizeCsvCell,
  sanitizeReportFilename,
  type NormalizedReportFilters,
  type ReportColumn,
  type ReportRow,
} from "@/lib/reports/report-template";

type TestRow = Record<string, string | number | null | undefined>;

class TestReport extends ReportTemplate<TestRow> {
  readonly calls: string[] = [];

  constructor(
    private readonly rows: TestRow[],
    private readonly reportColumns: ReportColumn[] = [
      { key: "id", header: "id" },
    ],
    private readonly reportFilename?: string,
  ) {
    super();
  }

  protected async fetchRows(
    filters: NormalizedReportFilters,
  ): Promise<TestRow[]> {
    this.calls.push(`fetch:${filters.from}:${filters.to}`);
    return this.rows;
  }

  protected columns(): ReportColumn[] {
    this.calls.push("columns");
    return this.reportColumns;
  }

  protected mapRow(row: TestRow): ReportRow {
    this.calls.push(`map:${String(row.id)}`);
    return row;
  }

  protected filename(filters: NormalizedReportFilters): string {
    this.calls.push("filename");
    return this.reportFilename ?? `test-${filters.from}_${filters.to}.csv`;
  }
}

describe("Template Method — fixed report algorithm", () => {
  it("calls normalize, fetchRows, columns, mapRow, and filename in fixed order", async () => {
    const report = new TestReport([{ id: "row-1" }, { id: "row-2" }]);
    const generated = await report.generate({ from: "2026-12-01", to: "2026-12-10" });

    expect(report.calls).toEqual([
      "fetch:2026-12-01:2026-12-10",
      "columns",
      "map:row-1",
      "map:row-2",
      "filename",
    ]);
    expect(generated.rowCount).toBe(2);
  });

  it("validates filters before invoking any hook", async () => {
    const report = new TestReport([{ id: "row-1" }]);
    await expect(
      report.generate({ from: "2026-12-10", to: "2026-12-01" }),
    ).rejects.toBeInstanceOf(InvalidReportFiltersError);
    expect(report.calls).toEqual([]);
  });

  it("produces BOM, header, CRLF rows, filename, count, and content type", async () => {
    const report = new TestReport(
      [{ id: "a", name: "Alpha" }],
      [
        { key: "id", header: "id" },
        { key: "name", header: "name" },
      ],
      "custom-report.csv",
    );
    const generated = await report.generate({ from: "2026-12-01", to: "2026-12-02" });

    expect(generated).toEqual({
      filename: "custom-report.csv",
      csv: "\uFEFFid,name\r\na,Alpha\r\n",
      rowCount: 1,
      contentType: "text/csv; charset=utf-8",
    });
    expect(generated.csv.startsWith("\uFEFF")).toBe(true);
    expect(generated.csv.split("\r\n")[0]).toBe("\uFEFFid,name");
  });

  it("uses the default filename hook and sanitizes unsafe names", async () => {
    class MinimalReport extends ReportTemplate<{ id: string }> {
      protected async fetchRows(): Promise<{ id: string }[]> {
        return [{ id: "1" }];
      }
      protected columns(): ReportColumn[] {
        return [{ key: "id", header: "id" }];
      }
      protected mapRow(row: { id: string }): ReportRow {
        return { id: row.id };
      }
    }
    const defaultReport = await new MinimalReport().generate({
      from: "2026-12-01",
      to: "2026-12-02",
    });
    expect(defaultReport.filename).toBe("report-2026-12-01_2026-12-02.csv");

    const unsafe = await new TestReport(
      [{ id: "1" }],
      [{ key: "id", header: "id" }],
      'evil"\r\n../../x.csv',
    ).generate({ from: "2026-12-01", to: "2026-12-02" });
    expect(unsafe.filename).not.toMatch(/["/\r\n]/);
    expect(unsafe.filename.endsWith(".csv")).toBe(true);
    expect(sanitizeReportFilename("../../etc/passwd")).not.toContain("/");
    expect(sanitizeReportFilename("")).toBe("report.csv");
  });
});

describe("Template Method — CSV escaping and formula injection guard", () => {
  it("quotes commas, double quotes, and newlines", () => {
    const csv = formatReportCsv(
      [
        { key: "id", header: "id" },
        { key: "note", header: "note" },
      ],
      [
        { id: "1", note: 'Hello, "world"' },
        { id: "2", note: "line1\nline2" },
        { id: "3", note: "plain" },
      ],
    );

    expect(csv).toContain('1,"Hello, ""world"""');
    expect(csv).toContain('2,"line1\nline2"');
    expect(csv).toContain("\r\n3,plain\r\n");
  });

  it("guards formula-triggering strings with an apostrophe", () => {
    expect(sanitizeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-cmd|' /C calc'!A0")).toBe("'-cmd|' /C calc'!A0");
    expect(sanitizeCsvCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeCsvCell("  =1+1")).toBe("'  =1+1");

    const csv = formatReportCsv(
      [{ key: "value", header: "value" }],
      [
        { value: "=CMD()" },
        { value: "+CMD()" },
        { value: "-CMD()" },
        { value: "@CMD()" },
      ],
    );
    expect(csv).toContain("\r\n'=CMD()\r\n");
    expect(csv).toContain("\r\n'+CMD()\r\n");
    expect(csv).toContain("\r\n'-CMD()\r\n");
    expect(csv).toContain("\r\n'@CMD()\r\n");
    expect(csv).not.toContain("\r\n=CMD()");
    expect(csv).not.toContain("\r\n+CMD()");
    expect(csv).not.toContain("\r\n-CMD()");
    expect(csv).not.toContain("\r\n@CMD()");
  });

  it("does not mangle plain negative numeric values but guards numeric-looking strings", () => {
    expect(sanitizeCsvCell(-5)).toBe("-5");
    expect(sanitizeCsvCell("-5")).toBe("'-5");
    expect(escapeCsvCell(-12.5)).toBe("-12.5");
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
    expect(sanitizeCsvCell(Number.NaN)).toBe("");
  });
});

describe("Template Method — filter normalization", () => {
  it("defaults to the last 30 days ending today in the clinic calendar", () => {
    expect(normalizeReportFilters({}, "2026-12-18")).toEqual({
      from: "2026-11-19",
      to: "2026-12-18",
    });
    expect(normalizeReportFilters({ from: "", to: "  " }, "2026-12-18")).toEqual({
      from: "2026-11-19",
      to: "2026-12-18",
    });
  });

  it("respects explicit bounds and treats empty strings as omitted", () => {
    expect(
      normalizeReportFilters(
        { from: "2026-12-01", to: "2026-12-05" },
        "2026-12-18",
      ),
    ).toEqual({ from: "2026-12-01", to: "2026-12-05" });

    expect(
      normalizeReportFilters({ from: "2026-12-10", to: "" }, "2026-12-18"),
    ).toEqual({ from: "2026-12-10", to: "2026-12-18" });

    expect(normalizeReportFilters({ to: "2026-12-05" }, "2026-12-18")).toEqual({
      from: "2026-11-06",
      to: "2026-12-05",
    });
  });

  it("rejects malformed, impossible, or inverted dates", () => {
    expect(() =>
      normalizeReportFilters({ from: "2026/12/01" }, "2026-12-18"),
    ).toThrow(InvalidReportFiltersError);
    expect(() =>
      normalizeReportFilters({ from: "2026-2-1" }, "2026-12-18"),
    ).toThrow(InvalidReportFiltersError);
    expect(() =>
      normalizeReportFilters({ to: "2026-02-30" }, "2026-12-18"),
    ).toThrow(InvalidReportFiltersError);
    expect(() =>
      normalizeReportFilters(
        { from: "2026-12-10", to: "2026-12-01" },
        "2026-12-18",
      ),
    ).toThrow(InvalidReportFiltersError);
  });
});
