import "server-only";

import { AppError } from "@/lib/domain/errors";
import type { UserAccount } from "@/lib/domain/types";
import {
  doctorIdFromRow,
  toUserAccount,
  type Row,
} from "@/lib/repositories/supabase/mappers";
import type { UserRepository } from "@/lib/repositories/ports";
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
  };
}
