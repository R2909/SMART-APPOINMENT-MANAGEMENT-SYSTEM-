import "server-only";

import type {
  Department,
  Doctor,
  DoctorWithDepartment,
  DoctorGender,
  Service,
  SessionType,
} from "@/lib/domain/types";
import { getRepositories } from "@/lib/container";

export async function listDepartments(): Promise<Department[]> {
  return getRepositories().catalog.listDepartments();
}

export async function listServices(): Promise<Service[]> {
  return getRepositories().catalog.listServices();
}

export async function listAllServices(): Promise<Service[]> {
  return getRepositories().catalog.listServices({ includeInactive: true });
}

export async function getService(
  serviceId: string,
): Promise<Service | undefined> {
  return getRepositories().catalog.getService(serviceId);
}

export async function getDepartment(
  departmentId: string,
): Promise<Department | undefined> {
  return getRepositories().catalog.getDepartment(departmentId);
}

export async function getDoctor(
  doctorId: string,
): Promise<Doctor | undefined> {
  return getRepositories().catalog.getDoctor(doctorId);
}

export async function listDoctorServiceLinks(): Promise<
  { doctorId: string; serviceId: string }[]
> {
  return getRepositories().catalog.listDoctorServiceLinks();
}

export async function getDoctorServices(
  doctorId: string,
): Promise<Service[]> {
  return getRepositories().catalog.getDoctorServices(doctorId);
}

export async function getDoctorsForService(
  serviceId: string,
): Promise<Doctor[]> {
  return getRepositories().catalog.getDoctorsForService(serviceId);
}

export async function doctorOffersService(
  doctorId: string,
  serviceId: string,
): Promise<boolean> {
  return getRepositories().catalog.doctorOffersService(doctorId, serviceId);
}

export async function listDoctors(filter?: {
  serviceId?: string;
  sessionType?: SessionType;
  gender?: DoctorGender;
  includeInactive?: boolean;
}): Promise<DoctorWithDepartment[]> {
  const repos = getRepositories();
  const [doctors, departments] = await Promise.all([
    repos.catalog.listDoctors(filter),
    repos.catalog.listDepartments(),
  ]);
  const departmentNames = new Map(
    departments.map((department) => [department.id, department.name]),
  );
  return doctors.map((doctor) => ({
    ...doctor,
    departmentName: departmentNames.get(doctor.departmentId) ?? "",
  }));
}

export async function getDoctorWithDepartment(
  doctorId: string,
): Promise<DoctorWithDepartment | undefined> {
  return getRepositories().catalog.getDoctorWithDepartment(doctorId);
}
