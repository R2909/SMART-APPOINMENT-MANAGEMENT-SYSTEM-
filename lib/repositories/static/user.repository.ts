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

    async findByIdForWorker(userId): Promise<UserAccount | undefined> {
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

    async updatePhone(userId, phone): Promise<void> {
      const user = getStore().users.find((item) => item.id === userId);
      if (!user) return;
      const trimmed = phone.trim();
      if (trimmed) user.phone = trimmed;
      else delete user.phone;
    },

    async updateDisplayName(userId, name): Promise<void> {
      const user = getStore().users.find((item) => item.id === userId);
      if (!user) return;
      const trimmed = name.trim();
      if (trimmed) user.name = trimmed;
    },

    async updatePasswordHash(userId, passwordHash): Promise<void> {
      const user = getStore().users.find((item) => item.id === userId);
      if (!user) return;
      user.passwordHash = passwordHash;
    },

    async setDisabled(userId, disabled): Promise<UserAccount | undefined> {
      const user = getStore().users.find((item) => item.id === userId);
      if (!user) return undefined;
      user.disabled = disabled;
      return user;
    },

    async setSessionVersion(userId, version): Promise<void> {
      const user = getStore().users.find((item) => item.id === userId);
      if (!user) return;
      user.sessionVersion = version;
    },
  };
}
