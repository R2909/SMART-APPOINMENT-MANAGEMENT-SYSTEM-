import { beforeEach, describe, expect, it } from "vitest";

import { walkCatalogTree } from "@/lib/catalog/catalog-iterator";
import { resetContainer } from "@/lib/container";
import type { Department, Doctor, Service } from "@/lib/domain/types";
import { buildCatalogTree } from "@/lib/services/catalog-tree";
import { getStore, resetStore } from "@/lib/store";

function makeDepartment(id: string): Department {
  return { id, name: `Department ${id}`, description: `Description ${id}` };
}

function makeDoctor(
  id: string,
  departmentId: string,
  isActive = true,
): Doctor {
  return {
    id,
    name: `Doctor ${id}`,
    title: "Specialist",
    departmentId,
    bio: "Bio",
    image: "/images/doctor.jpg",
    languages: ["Arabic"],
    sessionTypes: ["in_person"],
    gender: "female",
    yearsExperience: 5,
    isActive,
  };
}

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

function replaceCatalog(fixture: {
  departments: Department[];
  doctors: Doctor[];
  services: Service[];
  links: { doctorId: string; serviceId: string }[];
}): void {
  const store = getStore();
  store.departments = fixture.departments;
  store.doctors = fixture.doctors;
  store.services = fixture.services;
  store.doctorServices = fixture.links;
}

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("buildCatalogTree — repository to composite tree", () => {
  it("excludes inactive doctors and services by default and includes them on request", async () => {
    replaceCatalog({
      departments: [makeDepartment("dep1")],
      doctors: [
        makeDoctor("d-active", "dep1", true),
        makeDoctor("d-inactive", "dep1", false),
      ],
      services: [
        makeService("s-active", 40, true),
        makeService("s-inactive", 25, false),
      ],
      links: [
        { doctorId: "d-active", serviceId: "s-active" },
        { doctorId: "d-active", serviceId: "s-inactive" },
        { doctorId: "d-inactive", serviceId: "s-active" },
      ],
    });

    const activeOnly = await buildCatalogTree();
    expect(activeOnly.map((root) => root.id)).toEqual(["dep1"]);
    expect(activeOnly[0].children().map((child) => child.id)).toEqual([
      "d-active",
    ]);
    expect(
      activeOnly[0].children()[0].children().map((child) => child.id),
    ).toEqual(["s-active"]);
    expect(activeOnly[0].summary()).toEqual({
      departments: 1,
      activeDepartments: 1,
      doctors: 1,
      activeDoctors: 1,
      serviceOffers: 1,
      activeServiceOffers: 1,
      totalDurationMin: 40,
      minDurationMin: 40,
      maxDurationMin: 40,
    });

    const all = await buildCatalogTree({ includeInactive: true });
    expect(all[0].children().map((child) => child.id)).toEqual([
      "d-active",
      "d-inactive",
    ]);
    expect(all[0].children()[0].children().map((child) => child.id)).toEqual([
      "s-active",
      "s-inactive",
    ]);
    expect(all[0].children()[1].children().map((child) => child.id)).toEqual([
      "s-active",
    ]);
    expect(all[0].summary()).toMatchObject({
      departments: 1,
      activeDepartments: 1,
      doctors: 2,
      activeDoctors: 1,
      serviceOffers: 3,
      activeServiceOffers: 2,
      totalDurationMin: 105,
      minDurationMin: 25,
      maxDurationMin: 40,
    });
  });

  it("skips orphan doctors, ignores dangling links, and dedupes duplicate links", async () => {
    replaceCatalog({
      departments: [makeDepartment("dep1")],
      doctors: [
        makeDoctor("d1", "dep1"),
        makeDoctor("d-orphan", "dep-missing"),
      ],
      services: [makeService("s1", 30), makeService("s2", 45)],
      links: [
        { doctorId: "d1", serviceId: "s2" },
        { doctorId: "d1", serviceId: "s1" },
        { doctorId: "d1", serviceId: "s2" },
        { doctorId: "d1", serviceId: "s-missing" },
        { doctorId: "d-orphan", serviceId: "s1" },
      ],
    });

    const roots = await buildCatalogTree({ includeInactive: true });
    expect(roots.map((root) => root.id)).toEqual(["dep1"]);
    expect(roots[0].children().map((child) => child.id)).toEqual(["d1"]);
    expect(roots[0].children()[0].children().map((leaf) => leaf.id)).toEqual([
      "s1",
      "s2",
    ]);
    expect(roots[0].summary().doctors).toBe(1);
    expect(roots[0].summary().serviceOffers).toBe(2);

    const visitedIds = Array.from(walkCatalogTree(roots)).map(
      (visit) => visit.component.id,
    );
    expect(visitedIds).not.toContain("d-orphan");
    expect(visitedIds).not.toContain("s-missing");
  });

  it("preserves repository order for departments, doctors, and services", async () => {
    replaceCatalog({
      departments: [makeDepartment("dep-b"), makeDepartment("dep-a")],
      doctors: [
        makeDoctor("doc-b1", "dep-b"),
        makeDoctor("doc-a2", "dep-a"),
        makeDoctor("doc-a1", "dep-a"),
      ],
      services: [
        makeService("svc-2", 20),
        makeService("svc-1", 10),
        makeService("svc-3", 30),
      ],
      links: [
        { doctorId: "doc-a1", serviceId: "svc-3" },
        { doctorId: "doc-a1", serviceId: "svc-1" },
        { doctorId: "doc-a1", serviceId: "svc-2" },
      ],
    });

    const roots = await buildCatalogTree();
    expect(roots.map((root) => root.id)).toEqual(["dep-b", "dep-a"]);
    expect(roots[0].children().map((child) => child.id)).toEqual(["doc-b1"]);
    expect(roots[1].children().map((child) => child.id)).toEqual([
      "doc-a2",
      "doc-a1",
    ]);
    // Leaf order follows listServices(), not the link insertion order.
    expect(roots[1].children()[1].children().map((child) => child.id)).toEqual(
      ["svc-2", "svc-1", "svc-3"],
    );
  });

  it("keeps empty departments and service-less doctors with zero rollups", async () => {
    replaceCatalog({
      departments: [makeDepartment("dep-empty"), makeDepartment("dep-doctor")],
      doctors: [makeDoctor("doc-no-services", "dep-doctor")],
      services: [makeService("svc-unused", 30)],
      links: [],
    });

    const roots = await buildCatalogTree();
    expect(roots.map((root) => root.id)).toEqual(["dep-empty", "dep-doctor"]);

    expect(roots[0].children()).toEqual([]);
    expect(roots[0].summary()).toEqual({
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

    const doctor = roots[1].children()[0];
    expect(doctor.children()).toEqual([]);
    expect(doctor.summary()).toEqual({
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
    expect(roots[1].summary()).toMatchObject({
      doctors: 1,
      activeDoctors: 1,
      serviceOffers: 0,
      activeServiceOffers: 0,
      totalDurationMin: 0,
      minDurationMin: null,
      maxDurationMin: null,
    });
  });
});
