import "server-only";

import type {
  Department,
  Doctor,
  DoctorWithDepartment,
  Service,
} from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type {
  CatalogRepository,
  DoctorFilter,
} from "@/lib/repositories/ports";

/** Static (in-memory) catalog adapter backed by the shared demo store. */
export function createStaticCatalogRepository(): CatalogRepository {
  return {
    async listDepartments(): Promise<Department[]> {
      return [...getStore().departments];
    },

    async listServices(options): Promise<Service[]> {
      const services = getStore().services;
      return options?.includeInactive
        ? [...services]
        : services.filter((service) => service.isActive);
    },

    async getService(serviceId): Promise<Service | undefined> {
      return getStore().services.find((service) => service.id === serviceId);
    },

    async getDepartment(
      departmentId,
    ): Promise<Department | undefined> {
      return getStore().departments.find(
        (department) => department.id === departmentId,
      );
    },

    async getDoctor(doctorId): Promise<Doctor | undefined> {
      return getStore().doctors.find((doctor) => doctor.id === doctorId);
    },

    async listDoctors(filter?: DoctorFilter): Promise<Doctor[]> {
      const store = getStore();
      return store.doctors.filter((doctor) => {
        if (!filter?.includeInactive && !doctor.isActive) return false;
        if (
          filter?.sessionType &&
          !doctor.sessionTypes.includes(filter.sessionType)
        ) {
          return false;
        }
        if (filter?.gender && doctor.gender !== filter.gender) return false;
        if (
          filter?.serviceId &&
          !store.doctorServices.some(
            (link) =>
              link.doctorId === doctor.id &&
              link.serviceId === filter.serviceId,
          )
        ) {
          return false;
        }
        return true;
      });
    },

    async getDoctorWithDepartment(
      doctorId,
    ): Promise<DoctorWithDepartment | undefined> {
      const store = getStore();
      const doctor = store.doctors.find((item) => item.id === doctorId);
      if (!doctor) return undefined;
      const department = store.departments.find(
        (item) => item.id === doctor.departmentId,
      );
      return { ...doctor, departmentName: department?.name ?? "" };
    },

    async getDoctorServices(doctorId): Promise<Service[]> {
      const store = getStore();
      const ids = store.doctorServices
        .filter((link) => link.doctorId === doctorId)
        .map((link) => link.serviceId);
      return store.services.filter((service) => ids.includes(service.id));
    },

    async getDoctorsForService(serviceId): Promise<Doctor[]> {
      const store = getStore();
      const ids = store.doctorServices
        .filter((link) => link.serviceId === serviceId)
        .map((link) => link.doctorId);
      return store.doctors.filter(
        (doctor) => doctor.isActive && ids.includes(doctor.id),
      );
    },

    async doctorOffersService(doctorId, serviceId): Promise<boolean> {
      return getStore().doctorServices.some(
        (link) => link.doctorId === doctorId && link.serviceId === serviceId,
      );
    },

    async listDoctorServiceLinks(): Promise<
      { doctorId: string; serviceId: string }[]
    > {
      return getStore().doctorServices.map((link) => ({ ...link }));
    },

    async updateDoctorActive(
      doctorId,
      isActive,
    ): Promise<Doctor | undefined> {
      const doctor = getStore().doctors.find((item) => item.id === doctorId);
      if (!doctor) return undefined;
      doctor.isActive = isActive;
      return doctor;
    },

    async updateServiceActive(
      serviceId,
      isActive,
    ): Promise<Service | undefined> {
      const service = getStore().services.find((item) => item.id === serviceId);
      if (!service) return undefined;
      service.isActive = isActive;
      return service;
    },

    async updateDoctorProfile(
      doctorId,
      patch,
    ): Promise<Doctor | undefined> {
      const doctor = getStore().doctors.find((item) => item.id === doctorId);
      if (!doctor) return undefined;
      doctor.name = patch.name;
      doctor.title = patch.title;
      doctor.bio = patch.bio;
      doctor.languages = [...patch.languages];
      doctor.sessionTypes = [...patch.sessionTypes];
      return doctor;
    },
  };
}
