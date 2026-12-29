import "server-only";

import {
  walkCatalogTree,
  type CatalogVisit,
} from "@/lib/catalog/catalog-iterator";
import { buildCatalogTree } from "@/lib/services/catalog-tree";
import {
  ReportTemplate,
  type NormalizedReportFilters,
  type ReportColumn,
  type ReportRow,
} from "@/lib/reports/report-template";

const COLUMNS: ReportColumn[] = [
  { key: "level", header: "level" },
  { key: "kind", header: "kind" },
  { key: "id", header: "id" },
  { key: "name", header: "name" },
  { key: "parent_id", header: "parent_id" },
  { key: "is_active", header: "is_active" },
  { key: "doctors", header: "doctors" },
  { key: "service_offers", header: "service_offers" },
  { key: "active_service_offers", header: "active_service_offers" },
  { key: "total_duration_min", header: "total_duration_min" },
];

/**
 * Catalog snapshot CSV: every department, doctor, and service-offer node with
 * its subtree rollup. Rows are never date-filtered — the export always reflects
 * current catalog data; only the filename stamps the export date (`filters.to`).
 */
export class CatalogReport extends ReportTemplate<CatalogVisit> {
  protected async fetchRows(
    _filters: NormalizedReportFilters,
  ): Promise<CatalogVisit[]> {
    const roots = await buildCatalogTree({ includeInactive: true });
    return Array.from(walkCatalogTree(roots, "depth-first"));
  }

  protected columns(): ReportColumn[] {
    return COLUMNS;
  }

  protected mapRow(visit: CatalogVisit): ReportRow {
    const summary = visit.component.summary();
    return {
      level: visit.depth,
      kind: visit.component.kind,
      id: visit.component.id,
      name: visit.component.name,
      parent_id: visit.parentId ?? "",
      is_active: visit.component.isActive ? "true" : "false",
      doctors: summary.doctors,
      service_offers: summary.serviceOffers,
      active_service_offers: summary.activeServiceOffers,
      total_duration_min: summary.totalDurationMin,
    };
  }

  protected filename(filters: NormalizedReportFilters): string {
    return `catalog-${filters.to}.csv`;
  }
}
