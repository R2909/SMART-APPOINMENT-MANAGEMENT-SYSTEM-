/**
 * Identifier generation shared by services and repository adapters.
 *
 * Kept independent of `lib/store` so the service layer never has to import the
 * static data store. Uses the platform `crypto.randomUUID` (Node 19+ / edge /
 * browser) and is therefore safe in isomorphic modules.
 */
export function newId(prefix: string): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}
