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
  if (!next) {
    // #13 / A7 deactivation guard: refuse to hide a doctor who still has
    // future pending/confirmed appointments; return the conflicting ids.
    const appointments = await repos.appointments.listActiveByDoctor(doctorId);
    const blocking = appointments.filter(
      (appointment) =>
        (appointment.status === "pending" ||
          appointment.status === "confirmed") &&
        new Date(appointment.startAt).getTime() > Date.now(),
    );
    if (blocking.length > 0) {
      return fail(
        "DEACTIVATION_BLOCKED",
        "لا يمكن تعطيل الطبيب لوجود مواعيد مستقبلية مرتبطة به. ألغِ المواعيد أو أعد جدولتها أولًا.",
        undefined,
        { conflictingIds: blocking.map((appointment) => appointment.id) },
      );
    }
  }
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
