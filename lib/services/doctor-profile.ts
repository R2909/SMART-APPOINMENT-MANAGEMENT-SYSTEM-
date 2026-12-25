import "server-only";

import {
  ERROR_MESSAGES,
  fail,
  ok,
  type ActionResult,
} from "@/lib/contracts/action-result";
import { getRepositories } from "@/lib/container";
import type { Doctor, SessionUser } from "@/lib/domain/types";
import { getDoctor } from "@/lib/services/catalog";
import {
  updateDoctorProfileSchema,
  type UpdateDoctorProfileInput,
} from "@/lib/validation/schemas";

/**
 * Doctor self-service profile (issue #12 / D8).
 *
 * A doctor may edit only their own whitelisted display fields (name, title,
 * bio, languages, session types) and their contact phone (profiles.phone).
 * Role, active flag, department, gender and years of experience are never
 * writable here.
 */

export interface DoctorProfileData {
  doctor: Doctor;
  phone: string;
}

export async function getDoctorProfile(
  user: SessionUser,
): Promise<DoctorProfileData | undefined> {
  if (user.role !== "doctor" || !user.doctorId) return undefined;
  const doctor = await getDoctor(user.doctorId);
  if (!doctor) return undefined;
  const account = await getRepositories().users.findById(user.id);
  return { doctor, phone: account?.phone ?? user.phone ?? "" };
}

function fieldErrorsFrom(
  issues: { path: PropertyKey[]; message: string }[],
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

export async function updateDoctorProfile(
  actor: SessionUser,
  input: UpdateDoctorProfileInput,
): Promise<ActionResult<DoctorProfileData>> {
  if (actor.role !== "doctor" || !actor.doctorId) {
    return fail("FORBIDDEN", "هذا الإجراء للطبيب فقط.");
  }
  const parsed = updateDoctorProfileSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "INVALID_INPUT",
      "راجع الحقول المطلوبة.",
      fieldErrorsFrom(parsed.error.issues),
    );
  }

  const current = await getDoctor(actor.doctorId);
  if (!current) return fail("NOT_FOUND", ERROR_MESSAGES.NOT_FOUND);

  const repos = getRepositories();
  const updated = await repos.catalog.updateDoctorProfile(actor.doctorId, {
    name: parsed.data.name,
    title: parsed.data.title,
    bio: parsed.data.bio,
    languages: parsed.data.languages,
    sessionTypes: parsed.data.sessionTypes,
  });
  if (!updated) return fail("NOT_FOUND", ERROR_MESSAGES.NOT_FOUND);

  if (typeof parsed.data.phone === "string") {
    await repos.users.updatePhone(actor.id, parsed.data.phone);
  }
  // Keep the session display name (header/mobile nav/admin users) in sync with
  // the edited doctor name (review #52).
  await repos.users.updateDisplayName(actor.id, parsed.data.name);
  const account = await repos.users.findById(actor.id);
  return ok({ doctor: updated, phone: account?.phone ?? "" });
}
