/**
 * Password hashing — must match src/db/seed.mts exactly.
 * Format: scrypt:<salt hex>:<hash hex> (scryptSync, 64 bytes, default params).
 */

import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LEN = 64;

/** Seed-compatible hash. Used by seed.mts and any future user-creation flow. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LEN);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

/** Constant-time verification of a password against a stored hash. */
export function verifyPassword(
  password: string,
  stored: string,
): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  if (salt.length === 0 || expected.length !== KEY_LEN) return false;

  const actual = scryptSync(password, salt, KEY_LEN);
  return timingSafeEqual(actual, expected);
}

/** Async hashing keeps activation off the request event loop. Called only after token validation. */
export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LEN, (error, key) => error ? reject(error) : resolve(key));
  });
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}
