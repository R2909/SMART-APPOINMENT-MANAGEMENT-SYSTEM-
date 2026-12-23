import "server-only";

import { AppError } from "@/lib/domain/errors";
import type {
  Department,
  Doctor,
  DoctorWithDepartment,
  Service,
} from "@/lib/domain/types";
import {
  toDepartment,
  toDoctor,
  toService,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type {
  CatalogRepository,
  DoctorFilter,
} from "@/lib/repositories/ports";
import { createClient } from "@/lib/supabase/server";

function fail(): never {
  throw new AppError(
    "UNAVAILABLE",
    "تعذّر تحميل البيانات من قاعدة البيانات. حاول مرة أخرى.",
  );
}

/**
 * `doctors.profile_id` is intentionally not granted to `anon`; `select("*")`
 * would therefore fail for a public visitor. Always use the public column list.
 */
const DOCTOR_COLUMNS =
  "id, department_id, name, name_en, title, title_en, bio, bio_en, image, languages, session_types, gender, years_experience, is_active, created_at, updated_at";

export function createSupabaseCatalogRepository(): CatalogRepository {
  return {
    async listDepartments(): Promise<Department[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("departments")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error) fail();
      return ((data ?? []) as Row[]).map(toDepartment);
    },

    async listServices(options): Promise<Service[]> {
      const supabase = await createClient();
      let query = supabase.from("services").select("*").order("id");
      if (!options?.includeInactive) query = query.eq("is_active", true);
      const { data, error } = await query;
      if (error) fail();
      return ((data ?? []) as Row[]).map(toService);
    },

    async getService(serviceId): Promise<Service | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("id", serviceId)
        .maybeSingle();
      if (error) fail();
      return data ? toService(data as Row) : undefined;
    },

    async getDepartment(departmentId): Promise<Department | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("departments")
        .select("*")
        .eq("id", departmentId)
        .maybeSingle();
      if (error) fail();
      return data ? toDepartment(data as Row) : undefined;
    },

    async getDoctor(doctorId): Promise<Doctor | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctors")
        .select(DOCTOR_COLUMNS)
        .eq("id", doctorId)
        .maybeSingle();
      if (error) fail();
      return data ? toDoctor(data as Row) : undefined;
    },

    async listDoctors(filter?: DoctorFilter): Promise<Doctor[]> {
      const supabase = await createClient();
      let query = supabase.from("doctors").select(DOCTOR_COLUMNS).order("id");
      if (!filter?.includeInactive) query = query.eq("is_active", true);
      if (filter?.gender) query = query.eq("gender", filter.gender);
      if (filter?.sessionType) {
        query = query.contains("session_types", [filter.sessionType]);
      }

      if (filter?.serviceId) {
        const { data: links, error: linkError } = await supabase
          .from("doctor_services")
          .select("doctor_id")
          .eq("service_id", filter.serviceId);
        if (linkError) fail();
        const doctorIds = ((links ?? []) as Row[])
          .map((link) => String(link.doctor_id))
          .filter(Boolean);
        if (doctorIds.length === 0) return [];
        query = query.in("id", doctorIds);
      }

      const { data, error } = await query;
      if (error) fail();
      return ((data ?? []) as Row[]).map(toDoctor);
    },

    async getDoctorWithDepartment(
      doctorId,
    ): Promise<DoctorWithDepartment | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctors")
        .select(`${DOCTOR_COLUMNS}, departments(name)`)
        .eq("id", doctorId)
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      const row = data as Row;
      const department = row.departments as Row | Row[] | null;
      const departmentName = Array.isArray(department)
        ? String(department[0]?.name ?? "")
        : String(department?.name ?? "");
      return { ...toDoctor(row), departmentName };
    },

    async getDoctorServices(doctorId): Promise<Service[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctor_services")
        .select("services(id, name, description, duration_min, is_active)")
        .eq("doctor_id", doctorId);
      if (error) fail();
      return ((data ?? []) as Row[])
        .map((row) => row.services as Row | Row[] | null)
        .flatMap((service) => (Array.isArray(service) ? service : [service]))
        .filter((service): service is Row => Boolean(service))
        .map(toService);
    },

    async getDoctorsForService(serviceId): Promise<Doctor[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctor_services")
        .select(`doctors(${DOCTOR_COLUMNS})`)
        .eq("service_id", serviceId);
      if (error) fail();
      return ((data ?? []) as Row[])
        .map((row) => row.doctors as Row | Row[] | null)
        .flatMap((doctor) => (Array.isArray(doctor) ? doctor : [doctor]))
        .filter((doctor): doctor is Row => Boolean(doctor))
        .map(toDoctor)
        .filter((doctor) => doctor.isActive);
    },

    async doctorOffersService(doctorId, serviceId): Promise<boolean> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctor_services")
        .select("doctor_id")
        .eq("doctor_id", doctorId)
        .eq("service_id", serviceId)
        .maybeSingle();
      if (error) fail();
      return Boolean(data);
    },

    async listDoctorServiceLinks(): Promise<
      { doctorId: string; serviceId: string }[]
    > {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctor_services")
        .select("doctor_id, service_id");
      if (error) fail();
      return ((data ?? []) as Row[]).map((row) => ({
        doctorId: String(row.doctor_id),
        serviceId: String(row.service_id),
      }));
    },

    async updateDoctorActive(
      doctorId,
      isActive,
    ): Promise<Doctor | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("doctors")
        .update({ is_active: isActive })
        .eq("id", doctorId)
        .select("*")
        .maybeSingle();
      if (error) fail();
      return data ? toDoctor(data as Row) : undefined;
    },

    async updateServiceActive(
      serviceId,
      isActive,
    ): Promise<Service | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("services")
        .update({ is_active: isActive })
        .eq("id", serviceId)
        .select("*")
        .maybeSingle();
      if (error) fail();
      return data ? toService(data as Row) : undefined;
    },

    async updateDoctorProfile(doctorId, patch): Promise<Doctor | undefined> {
      const supabase = await createClient();
      // Migration 0013 RPC: verifies private.is_doctor_of(id, auth.uid()) and
      // updates whitelisted display columns via SECURITY DEFINER.
      const { data, error } = await supabase
        .rpc("update_doctor_profile", {
          p_doctor_id: doctorId,
          p_name: patch.name,
          p_title: patch.title,
          p_bio: patch.bio,
          p_languages: patch.languages,
          p_session_types: patch.sessionTypes,
        })
        .maybeSingle();
      if (error) fail();
      return data ? toDoctor(data as Row) : undefined;
    },
  };
}
