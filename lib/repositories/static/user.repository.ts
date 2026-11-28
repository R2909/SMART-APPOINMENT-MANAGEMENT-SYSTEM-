import "server-only";

import type { UserAccount } from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import type { UserRepository } from "@/lib/repositories/ports";

/** Static (in-memory) user adapter. */
export function createStaticUserRepository(): UserRepository {
  return {
    async findByEmail(email): Promise<UserAccount | undefined> {
      const normalized = email.trim().toLowerCase();
      return getStore().users.find(
        (user) => user.email.toLowerCase() === normalized,
      );
    },

    async findById(userId): Promise<UserAccount | undefined> {
      return getStore().users.find((user) => user.id === userId);
    },

    async list(): Promise<UserAccount[]> {
      return [...getStore().users];
    },

    async create(user): Promise<UserAccount> {
      const normalized: UserAccount = {
        ...user,
        email: user.email.trim().toLowerCase(),
      };
      getStore().users.push(normalized);
      return normalized;
    },

    async findDemoByRole(role): Promise<UserAccount | undefined> {
      return getStore().users.find((user) => user.role === role);
    },
  };
}
