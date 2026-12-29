import "server-only";

import {
  DepartmentComposite,
  DoctorComposite,
} from "@/lib/catalog/catalog-composite";
import { getRepositories } from "@/lib/container";
import type { Doctor, Service } from "@/lib/domain/types";

export interface BuildCatalogTreeOptions {
  /** Include inactive doctors and inactive service leaves. Defaults to `false`. */
  includeInactive?: boolean;
}

/**
 * Assembles the department → doctor → service composite tree from the catalog
 * repository. Repository order is preserved: departments follow
 * `listDepartments()`, doctors follow `listDoctors()`, and each doctor's service
 * leaves follow `listServices()` order. Doctors with an unknown department and
 * links pointing at unknown services are skipped; duplicate links collapse to
 * one leaf per `(doctorId, serviceId)`. Departments are always included.
 */
export async function buildCatalogTree(
  options: BuildCatalogTreeOptions = {},
): Promise<DepartmentComposite[]> {
  const includeInactive = options.includeInactive ?? false;
  const catalog = getRepositories().catalog;
  const [departments, doctors, services, links] = await Promise.all([
    catalog.listDepartments(),
    catalog.listDoctors({ includeInactive: true }),
    catalog.listServices({ includeInactive: true }),
    catalog.listDoctorServiceLinks(),
  ]);

  const servicesById = new Map<string, Service>();
  const serviceOrder = new Map<string, number>();
  services.forEach((service, index) => {
    servicesById.set(service.id, service);
    serviceOrder.set(service.id, index);
  });

  const linkedServiceIdsByDoctor = new Map<string, Set<string>>();
  for (const link of links) {
    let ids = linkedServiceIdsByDoctor.get(link.doctorId);
    if (!ids) {
      ids = new Set<string>();
      linkedServiceIdsByDoctor.set(link.doctorId, ids);
    }
    ids.add(link.serviceId);
  }

  const doctorsByDepartment = new Map<string, Doctor[]>();
  for (const doctor of doctors) {
    if (!includeInactive && !doctor.isActive) continue;
    const list = doctorsByDepartment.get(doctor.departmentId);
    if (list) {
      list.push(doctor);
    } else {
      doctorsByDepartment.set(doctor.departmentId, [doctor]);
    }
  }

  return departments.map((department) => {
    const composite = new DepartmentComposite(department);
    for (const doctor of doctorsByDepartment.get(department.id) ?? []) {
      const linkedIds = linkedServiceIdsByDoctor.get(doctor.id);
      const doctorServices: Service[] = [];
      if (linkedIds) {
        for (const serviceId of linkedIds) {
          const service = servicesById.get(serviceId);
          if (!service) continue; // dangling link to an unknown service id
          if (!includeInactive && !service.isActive) continue;
          doctorServices.push(service);
        }
        // Restore listServices() order regardless of link order.
        doctorServices.sort(
          (a, b) => serviceOrder.get(a.id)! - serviceOrder.get(b.id)!,
        );
      }
      composite.add(new DoctorComposite(doctor, doctorServices));
    }
    return composite;
  });
}
