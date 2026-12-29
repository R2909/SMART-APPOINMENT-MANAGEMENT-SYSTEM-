import { describe, expect, it } from "vitest";

import {
  DepartmentComposite,
  DoctorComposite,
  ServiceLeaf,
  type CatalogComponent,
  type CatalogSummary,
} from "@/lib/catalog/catalog-composite";
import type { Department, Doctor, Service } from "@/lib/domain/types";

function makeService(
  id: string,
  durationMin: number,
  isActive = true,
): Service {
  return {
    id,
    name: `Service ${id}`,
    description: `Description ${id}`,
    durationMin,
    isActive,
  };
}

function makeDoctor(id: string, isActive = true): Doctor {
  return {
    id,
    name: `Doctor ${id}`,
    title: "Specialist",
    departmentId: "dep-test",
    bio: "Bio",
    image: "/images/doctor.jpg",
    languages: ["Arabic"],
    sessionTypes: ["in_person"],
    gender: "female",
    yearsExperience: 5,
    isActive,
  };
}

function makeDepartment(id = "dep-test"): Department {
  return { id, name: `Department ${id}`, description: "Description" };
}

const SUMMARY_KEYS = [
  "departments",
  "activeDepartments",
  "doctors",
  "activeDoctors",
  "serviceOffers",
  "activeServiceOffers",
  "totalDurationMin",
  "minDurationMin",
  "maxDurationMin",
];

function buildTree() {
  const s1 = makeService("s1", 60, true);
  const s2 = makeService("s2", 30, true);
  const s3 = makeService("s3", 45, false);
  const s4 = makeService("s4", 90, true);

  const docA = new DoctorComposite(makeDoctor("doc-a", true), [s1, s2]);
  const docB = new DoctorComposite(makeDoctor("doc-b", false), [s3, s4]);
  const docC = new DoctorComposite(makeDoctor("doc-c", true), []);

  const department = new DepartmentComposite(makeDepartment("dep-test"));
  department.add(docA).add(docB).add(docC);

  return { s1, s2, s3, s4, docA, docB, docC, department };
}

describe("Composite — catalog tree as leaf and composite", () => {
  it("rolls a department summary up from doctors and service leaves", () => {
    const { department } = buildTree();

    expect(department.summary()).toEqual({
      departments: 1,
      activeDepartments: 1,
      doctors: 3,
      activeDoctors: 2,
      serviceOffers: 4,
      activeServiceOffers: 3,
      totalDurationMin: 225,
      minDurationMin: 30,
      maxDurationMin: 90,
    });
  });

  it("summarizes doctor composites and their service leaves", () => {
    const { docA, docB, docC, s1 } = buildTree();

    expect(docA.summary()).toEqual({
      departments: 0,
      activeDepartments: 0,
      doctors: 1,
      activeDoctors: 1,
      serviceOffers: 2,
      activeServiceOffers: 2,
      totalDurationMin: 90,
      minDurationMin: 30,
      maxDurationMin: 60,
    });
    expect(docB.summary()).toEqual({
      departments: 0,
      activeDepartments: 0,
      doctors: 1,
      activeDoctors: 0,
      serviceOffers: 2,
      activeServiceOffers: 1,
      totalDurationMin: 135,
      minDurationMin: 45,
      maxDurationMin: 90,
    });
    // A doctor with zero services still counts as a doctor, with no durations.
    expect(docC.summary()).toEqual({
      departments: 0,
      activeDepartments: 0,
      doctors: 1,
      activeDoctors: 1,
      serviceOffers: 0,
      activeServiceOffers: 0,
      totalDurationMin: 0,
      minDurationMin: null,
      maxDurationMin: null,
    });

    expect(new ServiceLeaf(s1).summary()).toEqual({
      departments: 0,
      activeDepartments: 0,
      doctors: 0,
      activeDoctors: 0,
      serviceOffers: 1,
      activeServiceOffers: 1,
      totalDurationMin: 60,
      minDurationMin: 60,
      maxDurationMin: 60,
    });
  });

  it("exposes leaf metadata and exposes children shape at every level", () => {
    const { s1, docA, docB, docC, department } = buildTree();

    const leaf = new ServiceLeaf(s1);
    expect(leaf.kind).toBe("service");
    expect(leaf.id).toBe("s1");
    expect(leaf.name).toBe("Service s1");
    expect(leaf.isActive).toBe(true);
    expect(leaf.children()).toEqual([]);

    expect(docA.kind).toBe("doctor");
    expect(docA.children().map((child) => [child.kind, child.id])).toEqual([
      ["service", "s1"],
      ["service", "s2"],
    ]);
    expect(docC.children()).toEqual([]);

    expect(department.kind).toBe("department");
    expect(department.isActive).toBe(true);
    expect(department.children()).toEqual([docA, docB, docC]);
    expect(
      department.children().every((child) => child.kind === "doctor"),
    ).toBe(true);
  });

  it("answers the same summary() contract for a leaf, a doctor, and a department", () => {
    const { s1, docA, department } = buildTree();
    const components: CatalogComponent[] = [
      new ServiceLeaf(s1),
      docA,
      department,
    ];

    for (const component of components) {
      const summary: CatalogSummary = component.summary();
      expect(Object.keys(summary).sort()).toEqual([...SUMMARY_KEYS].sort());
      expect(typeof component.kind).toBe("string");
      expect(typeof component.id).toBe("string");
      expect(typeof component.name).toBe("string");
      expect(typeof component.isActive).toBe("boolean");
      expect(Array.isArray(component.children())).toBe(true);
    }
  });

  it("gives an empty department zero counts and null min/max", () => {
    const empty = new DepartmentComposite(makeDepartment("dep-empty"));

    expect(empty.children()).toEqual([]);
    expect(empty.summary()).toEqual({
      departments: 1,
      activeDepartments: 1,
      doctors: 0,
      activeDoctors: 0,
      serviceOffers: 0,
      activeServiceOffers: 0,
      totalDurationMin: 0,
      minDurationMin: null,
      maxDurationMin: null,
    });
  });

  it("ignores duplicate doctors added to a department composite", () => {
    const { docA, department } = buildTree();
    expect(department.children()).toHaveLength(3);

    department.add(docA);

    expect(department.children()).toHaveLength(3);
    expect(department.summary().doctors).toBe(3);
  });

  it("ignores duplicate services passed to a doctor composite", () => {
    const s1 = makeService("s1", 60, true);
    const doc = new DoctorComposite(makeDoctor("doc-dup", true), [s1, s1]);

    expect(doc.children()).toHaveLength(1);
    expect(doc.summary().serviceOffers).toBe(1);
    expect(doc.summary().totalDurationMin).toBe(60);
  });
});
