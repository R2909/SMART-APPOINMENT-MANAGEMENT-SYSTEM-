/**
 * GoF Composite: catalog nodes (department → doctor → service) share one
 * {@link CatalogComponent} contract so a leaf and a whole department answer
 * `summary()` the same way; composites delegate to children and combine the
 * numbers. Unlike Decorator it adds no behaviour to a wrapped component, and
 * unlike Chain of Responsibility it aggregates every child rather than passing
 * a request along until one handler stops it.
 */

import type { Department, Doctor, Service } from "@/lib/domain/types";

export type CatalogKind = "department" | "doctor" | "service";

/**
 * Subtree rollup shared by every catalog node. The domain has no department
 * active flag yet, so `departments` counts nodes and `activeDepartments`
 * mirrors it until one exists.
 */
export interface CatalogSummary {
  departments: number;
  activeDepartments: number;
  doctors: number;
  activeDoctors: number;
  serviceOffers: number;
  activeServiceOffers: number;
  totalDurationMin: number;
  minDurationMin: number | null;
  maxDurationMin: number | null;
}

export interface CatalogComponent {
  readonly kind: CatalogKind;
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  summary(): CatalogSummary;
  children(): readonly CatalogComponent[];
}

function emptySummary(): CatalogSummary {
  return {
    departments: 0,
    activeDepartments: 0,
    doctors: 0,
    activeDoctors: 0,
    serviceOffers: 0,
    activeServiceOffers: 0,
    totalDurationMin: 0,
    minDurationMin: null,
    maxDurationMin: null,
  };
}

function minNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

function maxNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

function mergeSummaries(a: CatalogSummary, b: CatalogSummary): CatalogSummary {
  return {
    departments: a.departments + b.departments,
    activeDepartments: a.activeDepartments + b.activeDepartments,
    doctors: a.doctors + b.doctors,
    activeDoctors: a.activeDoctors + b.activeDoctors,
    serviceOffers: a.serviceOffers + b.serviceOffers,
    activeServiceOffers: a.activeServiceOffers + b.activeServiceOffers,
    totalDurationMin: a.totalDurationMin + b.totalDurationMin,
    minDurationMin: minNullable(a.minDurationMin, b.minDurationMin),
    maxDurationMin: maxNullable(a.maxDurationMin, b.maxDurationMin),
  };
}

function sumChildren(
  base: CatalogSummary,
  children: readonly CatalogComponent[],
): CatalogSummary {
  return children.reduce(
    (acc, child) => mergeSummaries(acc, child.summary()),
    base,
  );
}

/** Leaf node: one service offered by a doctor (or standalone). */
export class ServiceLeaf implements CatalogComponent {
  readonly kind = "service" as const;
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly durationMin: number;

  constructor(service: Service) {
    this.id = service.id;
    this.name = service.name;
    this.isActive = service.isActive;
    this.durationMin = service.durationMin;
  }

  children(): readonly CatalogComponent[] {
    return [];
  }

  summary(): CatalogSummary {
    return {
      ...emptySummary(),
      serviceOffers: 1,
      activeServiceOffers: this.isActive ? 1 : 0,
      totalDurationMin: this.durationMin,
      minDurationMin: this.durationMin,
      maxDurationMin: this.durationMin,
    };
  }
}

/**
 * Composite node: a doctor owning the {@link ServiceLeaf} children passed at
 * construction (in array order). Duplicate service ids are ignored so one
 * (doctor, service) pair yields one leaf.
 */
export class DoctorComposite implements CatalogComponent {
  readonly kind = "doctor" as const;
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  private readonly serviceLeaves: ServiceLeaf[] = [];

  constructor(doctor: Doctor, services: readonly Service[] = []) {
    this.id = doctor.id;
    this.name = doctor.name;
    this.isActive = doctor.isActive;
    const seen = new Set<string>();
    for (const service of services) {
      if (seen.has(service.id)) continue;
      seen.add(service.id);
      this.serviceLeaves.push(new ServiceLeaf(service));
    }
  }

  children(): readonly CatalogComponent[] {
    return this.serviceLeaves;
  }

  summary(): CatalogSummary {
    const own: CatalogSummary = {
      ...emptySummary(),
      doctors: 1,
      activeDoctors: this.isActive ? 1 : 0,
    };
    return this.summarizeChildren(own);
  }

  private summarizeChildren(base: CatalogSummary): CatalogSummary {
    return sumChildren(base, this.serviceLeaves);
  }
}

/**
 * Composite node: a department owning doctor composites added via `add()`.
 * The domain has no department active flag yet, so `isActive` is always `true`
 * and `activeDepartments` mirrors `departments` until one exists. Doctors with
 * an id already added are ignored (one child per doctor id).
 */
export class DepartmentComposite implements CatalogComponent {
  readonly kind = "department" as const;
  readonly id: string;
  readonly name: string;
  readonly isActive = true;
  private readonly doctorChildren: DoctorComposite[] = [];
  private readonly seenDoctorIds = new Set<string>();

  constructor(department: Department) {
    this.id = department.id;
    this.name = department.name;
  }

  add(child: DoctorComposite): this {
    if (this.seenDoctorIds.has(child.id)) return this;
    this.seenDoctorIds.add(child.id);
    this.doctorChildren.push(child);
    return this;
  }

  children(): readonly CatalogComponent[] {
    return this.doctorChildren;
  }

  summary(): CatalogSummary {
    const own: CatalogSummary = {
      ...emptySummary(),
      departments: 1,
      activeDepartments: 1,
    };
    return this.summarizeChildren(own);
  }

  private summarizeChildren(base: CatalogSummary): CatalogSummary {
    return sumChildren(base, this.doctorChildren);
  }
}
