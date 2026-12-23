import "server-only";

import { randomBytes } from "node:crypto";

import { hashPassword } from "@/lib/auth/password";
import {
  ERROR_MESSAGES,
  fail,
  ok,
  type ActionResult,
} from "@/lib/contracts/action-result";
import { getRepositories } from "@/lib/container";
import { newId } from "@/lib/domain/ids";
import type {
  Role,
  SessionUser,
  StaffAuditEvent,
  UserAccount,
} from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import {
  disableUserSchema,
  inviteStaffSchema,
} from "@/lib/validation/schemas";

/**
 * Staff lifecycle primitives (#15): invite and disable/enable without UI.
 *
 * Authorization: admin only. Role changes are never accepted here except the
 * invited role (doctor/admin). Disabling revokes existing static sessions by
 * bumping `sessionVersion`, and refuses to disable the last active admin.
 *
 * Audit: every mutation appends to the static staff audit trail
 * (`getStore().staffAuditEvents`). Durable Supabase audit storage is a pending
 * human decision (see docs/reports/BACKEND-2026-12-22.md); in Supabase mode the
 * event is also logged server-side.
 */

export interface InviteStaffInput {
  name: string;
  email: string;
  role: "doctor" | "admin";
}

export interface InviteStaffResult {
  userId: string;
  email: string;
  role: Role;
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

function recordStaffAudit(event: Omit<StaffAuditEvent, "id" | "createdAt">): void {
  const entry: StaffAuditEvent = {
    id: newId("sa"),
    ...event,
    createdAt: new Date().toISOString(),
  };
  getStore().staffAuditEvents.unshift(entry);
}

export function listStaffAuditEvents(): StaffAuditEvent[] {
  return [...getStore().staffAuditEvents];
}

export async function inviteStaff(
  actor: SessionUser,
  input: InviteStaffInput,
): Promise<ActionResult<InviteStaffResult>> {
  if (actor.role !== "admin") {
    return fail("FORBIDDEN", ERROR_MESSAGES.FORBIDDEN);
  }
  const parsed = inviteStaffSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "INVALID_INPUT",
      "راجع الحقول المطلوبة.",
      fieldErrorsFrom(parsed.error.issues),
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const repos = getRepositories();
  if (await repos.users.findByEmail(email)) {
    return fail("DUPLICATE_EMAIL", ERROR_MESSAGES.DUPLICATE_EMAIL, {
      email: "البريد مستخدم بالفعل.",
    });
  }

  const account: UserAccount = {
    id: newId("u"),
    name: parsed.data.name.trim(),
    email,
    // Random unusable initial secret; the staff member sets a password later.
    passwordHash: hashPassword(randomBytes(24).toString("hex")),
    role: parsed.data.role,
    isGuest: false,
    disabled: false,
    sessionVersion: 0,
    createdAt: new Date().toISOString(),
  };
  const created = await repos.users.create(account);
  recordStaffAudit({
    type: "staff.invited",
    actorId: actor.id,
    actorName: actor.name,
    targetId: created.id,
    targetEmail: created.email,
    summary: `staff.invited role=${created.role}`,
  });
  return ok({
    userId: created.id,
    email: created.email,
    role: created.role,
  });
}

export interface DisableUserInput {
  userId: string;
  disabled?: boolean;
}

export async function disableUser(
  actor: SessionUser,
  input: DisableUserInput,
): Promise<ActionResult<UserAccount>> {
  if (actor.role !== "admin") {
    return fail("FORBIDDEN", ERROR_MESSAGES.FORBIDDEN);
  }
  const parsed = disableUserSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "INVALID_INPUT",
      "راجع الحقول المطلوبة.",
      fieldErrorsFrom(parsed.error.issues),
    );
  }
  const repos = getRepositories();
  const target = await repos.users.findById(parsed.data.userId);
  if (!target) return fail("NOT_FOUND", ERROR_MESSAGES.NOT_FOUND);

  const nextDisabled = parsed.data.disabled ?? true;
  if (target.id === actor.id && nextDisabled) {
    return fail("FORBIDDEN", "لا يمكنك تعطيل حسابك الحالي.");
  }
  if (target.role === "admin" && nextDisabled) {
    const users = await repos.users.list();
    const otherActiveAdmins = users.filter(
      (user) =>
        user.role === "admin" && user.id !== target.id && !user.disabled,
    );
    if (otherActiveAdmins.length === 0) {
      return fail("INVALID_TRANSITION", "لا يمكن تعطيل آخر مدير نشط.");
    }
  }

  const previousVersion = target.sessionVersion ?? 0;
  const nextVersion = nextDisabled ? previousVersion + 1 : previousVersion;
  const updated = await repos.users.setDisabled(target.id, nextDisabled);
  if (!updated) return fail("NOT_FOUND", ERROR_MESSAGES.NOT_FOUND);

  if (nextDisabled) {
    await repos.users.setSessionVersion(target.id, nextVersion);
  }

  recordStaffAudit({
    type: nextDisabled ? "staff.disabled" : "staff.enabled",
    actorId: actor.id,
    actorName: actor.name,
    targetId: updated.id,
    targetEmail: updated.email,
    summary: nextDisabled ? "staff.disabled" : "staff.enabled",
  });

  return ok({ ...updated, sessionVersion: nextVersion });
}
