import "server-only";

import type { Doctor, Service, SessionUser } from "@/lib/domain/types";
import { fail, ok, type ActionResult } from "@/lib/contracts/action-result";
import { getRepositories } from "@/lib/container";

function requireAdmin(actor: SessionUser): ActionResult<never> | null {
  if (actor.role !== "admin") {
    return fail("FORBIDDEN", "هذا الإجراء للإدارة فقط.");
  }
  return null;
}

export async function toggleDoctorActive(
  actor: SessionUser,
  doctorId: string,
  isActive?: boolean,
): Promise<ActionResult<Doctor>> {
  const denied = requireAdmin(actor);
  if (denied) return denied;

  const repos = getRepositories();
  const doctor = await repos.catalog.getDoctor(doctorId);
  if (!doctor) return fail("NOT_FOUND", "الطبيب غير موجود.");

  const next = typeof isActive === "boolean" ? isActive : !doctor.isActive;
  const updated = await repos.catalog.updateDoctorActive(doctorId, next);
  if (!updated) return fail("NOT_FOUND", "الطبيب غير موجود.");
  return ok(updated);
}

export async function toggleServiceActive(
  actor: SessionUser,
  serviceId: string,
  isActive?: boolean,
): Promise<ActionResult<Service>> {
  const denied = requireAdmin(actor);
  if (denied) return denied;

  const repos = getRepositories();
  const service = await repos.catalog.getService(serviceId);
  if (!service) return fail("NOT_FOUND", "الخدمة غير موجودة.");

  const next = typeof isActive === "boolean" ? isActive : !service.isActive;
  const updated = await repos.catalog.updateServiceActive(serviceId, next);
  if (!updated) return fail("NOT_FOUND", "الخدمة غير موجودة.");
  return ok(updated);
}
