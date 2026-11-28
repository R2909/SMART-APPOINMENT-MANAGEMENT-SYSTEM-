import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SCHEME = "scrypt";

/**
 * Hashes a password with Node's `scryptSync`.
 * Format: `scrypt:<salt-hex>:<derived-key-hex>`.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${SCHEME}:${salt}:${derived}`;
}

/** Constant-time verification of a password against a stored hash. */
export function verifyPassword(password: string, storedHash: string): boolean {
  const [scheme, salt, hash] = storedHash.split(":");
  if (scheme !== SCHEME || !salt || !hash) return false;

  try {
    const expected = Buffer.from(hash, "hex");
    const derived = scryptSync(password, salt, KEY_LENGTH);
    if (expected.length !== derived.length) return false;
    return timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}
