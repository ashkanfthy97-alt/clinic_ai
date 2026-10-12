import "server-only";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const MAXMEM = 64 * 1024 * 1024;
const DUMMY_SALT = Buffer.from("AAAAAAAAAAAAAAAAAAAAAA", "base64url");
const DUMMY_KEY = Buffer.alloc(KEY_LENGTH);

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAXMEM }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12 || password.length > 128) throw new Error("Invalid password");
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
  if (password.length > 128) return false;
  const parts = encoded?.split("$");
  const validFormat = parts?.length === 6 && parts[0] === "scrypt";
  const n = validFormat ? Number(parts[1]) : N;
  const r = validFormat ? Number(parts[2]) : R;
  const p = validFormat ? Number(parts[3]) : P;
  const salt = validFormat ? Buffer.from(parts[4], "base64url") : DUMMY_SALT;
  const expected = validFormat ? Buffer.from(parts[5], "base64url") : DUMMY_KEY;
  if (!Number.isInteger(n) || n !== N || r !== R || p !== P || expected.length !== KEY_LENGTH || salt.length !== 16) {
    await derive(password || "invalid", DUMMY_SALT);
    return false;
  }
  const actual = await derive(password || "invalid", salt);
  return timingSafeEqual(actual, expected) && Boolean(encoded);
}
