import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const PREFIX = "scrypt";
const KEY_LENGTH = 64;

/** Hash a password with scrypt and a random salt. Format: scrypt:<salt-hex>:<hash-hex> */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LENGTH);
  return `${PREFIX}:${salt.toString("hex")}:${hash.toString("hex")}`;
}

/** True when the stored value is already a scrypt hash produced by hashPassword(). */
export function isHashedPassword(stored: string): boolean {
  return typeof stored === "string" && stored.startsWith(`${PREFIX}:`);
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

/**
 * Verify a password against either a scrypt hash or a legacy plaintext value.
 * Legacy plaintext support exists only so old rows can be upgraded on login.
 */
export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (isHashedPassword(stored)) {
    const [, saltHex, hashHex] = stored.split(":");
    if (!saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
  return constantTimeEqual(password, stored);
}
