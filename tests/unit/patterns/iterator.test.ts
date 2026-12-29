import { describe, expect, it } from "vitest";

import type {
  CatalogComponent,
  CatalogSummary,
} from "@/lib/catalog/catalog-composite";
import {
  CatalogTreeIterator,
  walkCatalogTree,
  type CatalogVisit,
} from "@/lib/catalog/catalog-iterator";
import {
  DepartmentComposite,
  DoctorComposite,
  ServiceLeaf,
} from "@/lib/catalog/catalog-composite";
import type { Department, Service } from "@/lib/domain/types";

const ZERO: CatalogSummary = {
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

function stub(
  id: string,
  children: CatalogComponent[] = [],
): CatalogComponent {
  return {
    kind: "department",
    id,
    name: id,
    isActive: true,
    summary: () => ZERO,
    children: () => children,
  };
}

/** a → [a1 → [a1x], a2], b → [b1] */
function buildStubTree(): CatalogComponent[] {
  const a1x = stub("a1x");
  const a1 = stub("a1", [a1x]);
  const a2 = stub("a2");
  const a = stub("a", [a1, a2]);
  const b1 = stub("b1");
  const b = stub("b", [b1]);
  return [a, b];
}

function ids(visits: CatalogVisit[]) {
  return visits.map((visit) => [
    visit.component.id,
    visit.depth,
    visit.parentId,
  ]);
}

describe("Iterator — catalog tree traversal", () => {
  it("walks depth-first in pre-order with depth and parentId", () => {
    const visits = Array.from(new CatalogTreeIterator(buildStubTree()));

    expect(ids(visits)).toEqual([
      ["a", 0, null],
      ["a1", 1, "a"],
      ["a1x", 2, "a1"],
      ["a2", 1, "a"],
      ["b", 0, null],
      ["b1", 1, "b"],
    ]);
  });

  it("walks breadth-first in level order", () => {
    const visits = Array.from(
      new CatalogTreeIterator(buildStubTree(), "breadth-first"),
    );

    expect(ids(visits)).toEqual([
      ["a", 0, null],
      ["b", 0, null],
      ["a1", 1, "a"],
      ["a2", 1, "a"],
      ["b1", 1, "b"],
      ["a1x", 2, "a1"],
    ]);
  });

  it("returns done once exhausted and keeps returning done", () => {
    const iterator = new CatalogTreeIterator(buildStubTree());
    let count = 0;
    while (!iterator.next().done) count += 1;
    expect(count).toBe(6);

    expect(iterator.next()).toEqual({ done: true, value: undefined });
    expect(iterator.next()).toEqual({ done: true, value: undefined });
  });

  it("is single-pass: iterating the same instance again yields nothing", () => {
    const iterator = new CatalogTreeIterator(buildStubTree());
    expect(iterator[Symbol.iterator]()).toBe(iterator);

    const first = Array.from(iterator);
    expect(first).toHaveLength(6);
    expect(Array.from(iterator)).toEqual([]);
  });

  it("walkCatalogTree returns a fresh iterator each time it is iterated", () => {
    const walk = walkCatalogTree(buildStubTree(), "breadth-first");

    const first = Array.from(walk);
    const second = Array.from(walk);
    expect(first).toHaveLength(6);
    expect(ids(second)).toEqual(ids(first));

    // for..of works repeatedly against the same iterable.
    const viaLoop: string[] = [];
    for (const visit of walk) viaLoop.push(visit.component.id);
    for (const visit of walk) viaLoop.push(visit.component.id);
    expect(viaLoop).toHaveLength(12);
  });

  it("handles a leaf root and an empty roots array", () => {
    const leaf = new ServiceLeaf({
      id: "s1",
      name: "Service s1",
      description: "Desc",
      durationMin: 50,
      isActive: true,
    } satisfies Service);

    expect(ids(Array.from(walkCatalogTree([leaf])))).toEqual([
      ["s1", 0, null],
    ]);
    expect(ids(Array.from(walkCatalogTree([leaf], "breadth-first")))).toEqual([
      ["s1", 0, null],
    ]);

    expect(Array.from(walkCatalogTree([]))).toEqual([]);
    expect(Array.from(walkCatalogTree([], "breadth-first"))).toEqual([]);
  });

  it("visits a shared component only once (first encounter wins)", () => {
    const shared = stub("shared");
    const left = stub("left", [shared]);
    const right = stub("right", [shared]);
    const root = stub("root", [left, right]);

    expect(ids(Array.from(walkCatalogTree([root])))).toEqual([
      ["root", 0, null],
      ["left", 1, "root"],
      ["shared", 2, "left"],
      ["right", 1, "root"],
    ]);
    expect(
      ids(Array.from(walkCatalogTree([root], "breadth-first"))),
    ).toEqual([
      ["root", 0, null],
      ["left", 1, "root"],
      ["right", 1, "root"],
      ["shared", 2, "left"],
    ]);
  });

  it("skips duplicate root instances", () => {
    const root = stub("root");

    expect(ids(Array.from(walkCatalogTree([root, root])))).toEqual([
      ["root", 0, null],
    ]);
  });

  it("terminates on cyclic child graphs in DFS and BFS", () => {
    const buildCycle = () => {
      const childrenA: CatalogComponent[] = [];
      const childrenB: CatalogComponent[] = [];
      const a: CatalogComponent = {
        kind: "department",
        id: "a",
        name: "a",
        isActive: true,
        summary: () => ZERO,
        children: () => childrenA,
      };
      const b: CatalogComponent = {
        kind: "department",
        id: "b",
        name: "b",
        isActive: true,
        summary: () => ZERO,
        children: () => childrenB,
      };
      childrenA.push(b);
      childrenB.push(a);
      return a;
    };

    expect(ids(Array.from(walkCatalogTree([buildCycle()])))).toEqual([
      ["a", 0, null],
      ["b", 1, "a"],
    ]);
    expect(
      ids(Array.from(walkCatalogTree([buildCycle()], "breadth-first"))),
    ).toEqual([
      ["a", 0, null],
      ["b", 1, "a"],
    ]);
  });

  it("walks a real composite department tree in DFS order", () => {
    const department = new DepartmentComposite({
      id: "dep1",
      name: "Department dep1",
      description: "Desc",
    } satisfies Department);
    const doctor = {
      id: "d1",
      name: "Doctor d1",
      title: "Specialist",
      departmentId: "dep1",
      bio: "Bio",
      image: "/images/doctor.jpg",
      languages: ["Arabic"],
      sessionTypes: ["in_person"] as ("in_person" | "online")[],
      gender: "female" as const,
      yearsExperience: 5,
      isActive: true,
    };
    const services: Service[] = [
      {
        id: "s1",
        name: "Service s1",
        description: "Desc",
        durationMin: 50,
        isActive: true,
      },
      {
        id: "s2",
        name: "Service s2",
        description: "Desc",
        durationMin: 30,
        isActive: false,
      },
    ];
    department.add(new DoctorComposite(doctor, services));

    expect(ids(Array.from(walkCatalogTree([department])))).toEqual([
      ["dep1", 0, null],
      ["d1", 1, "dep1"],
      ["s1", 2, "d1"],
      ["s2", 2, "d1"],
    ]);
  });
});
