import "server-only";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import type { Role, SessionUser } from "@/lib/domain/types";

export async function requirePageRole(roles: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect("/");
  return user;
}

export async function requirePageUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  return user;
}
