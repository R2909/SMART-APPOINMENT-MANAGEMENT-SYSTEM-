import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { UserAccount } from "@/lib/domain/types";
import {
  doctorIdFromRow,
  toUserAccount,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type { UserRepository } from "@/lib/repositories/ports";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function fail(): never {
  throw new AppError(
    "UNAVAILABLE",
    "تعذّر تحميل بيانات المستخدمين. حاول مرة أخرى.",
  );
}

const PROFILE_SELECT = "*, doctors(id)";

export function createSupabaseUserRepository(): UserRepository {
  return {
    async findByEmail(email): Promise<UserAccount | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("email", email.trim().toLowerCase())
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      return toUserAccount(data as Row, doctorIdFromRow(data as Row));
    },

    async findById(userId): Promise<UserAccount | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("id", userId)
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      return toUserAccount(data as Row, doctorIdFromRow(data as Row));
    },

    async findByIdForWorker(userId): Promise<UserAccount | undefined> {
      // Cron has no user session; profiles has SELECT for authenticated only
      // (0005_rls.sql), so the reminder opt-out lookup needs service_role.
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("id", userId)
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      return toUserAccount(data as Row, doctorIdFromRow(data as Row));
    },

    async list(): Promise<UserAccount[]> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .order("created_at", { ascending: true });
      if (error) fail();
      return ((data ?? []) as Row[]).map((row) =>
        toUserAccount(row, doctorIdFromRow(row)),
      );
    },

    async create(_user): Promise<UserAccount> {
      throw new AppError(
        "UNAVAILABLE",
        "إنشاء المستخدمين يتم عبر Supabase Auth وليس من طبقة التطبيق.",
      );
    },

    async findDemoByRole(role): Promise<UserAccount | undefined> {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("role", role)
        .limit(1)
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      return toUserAccount(data as Row, doctorIdFromRow(data as Row));
    },

    async updatePhone(userId, phone): Promise<void> {
      const supabase = await createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ phone: phone.trim() || null })
        .eq("id", userId);
      if (error) fail();
    },

    async updateDisplayName(userId, name): Promise<void> {
      const supabase = await createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name.trim() })
        .eq("id", userId);
      if (error) fail();
    },

    async updatePasswordHash(_userId, _passwordHash): Promise<void> {
      throw new AppError(
        "UNAVAILABLE",
        "كلمة المرور تُدار عبر Supabase Auth وليس من طبقة التطبيق.",
      );
    },

    async setDisabled(userId, disabled): Promise<UserAccount | undefined> {
      // Supabase Auth Admin bans the user so signInWithPassword fails with the
      // same generic credentials error (no account enumeration).
      const admin = createAdminClient();
      const { error: banError } = await admin.auth.admin.updateUserById(
        userId,
        { ban_duration: disabled ? "876000h" : "none" },
      );
      if (banError) fail();

      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("id", userId)
        .maybeSingle();
      if (error) fail();
      if (!data) return undefined;
      return toUserAccount(data as Row, doctorIdFromRow(data as Row));
    },

    async setSessionVersion(_userId, _version): Promise<void> {
      // Supabase JWTs cannot be revoked server-side without a session table;
      // documented limitation (see docs/reports/BACKEND-2026-12-22.md).
    },
  };
}
