import { createHash, randomBytes } from "node:crypto";

export function randomId(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Account recovery code, e.g. `K7M2-Q9XA-…`: 20 characters (100 bits) in groups of four, no look-alike letters. */
export function recoveryCode(): string {
  const chars = [...randomBytes(20)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return chars.match(/.{4}/g)!.join("-");
}

/** What the user typed or pasted (any case, with or without dashes/spaces) → the form that is hashed. */
export const normalizeRecoveryCode = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();

/** Short code shown on both phone and browser, e.g. `7K2-M9Q`. */
export function sessionCode(): string {
  const bytes = randomBytes(6);
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${chars.slice(0, 3).join("")}-${chars.slice(3).join("")}`;
}
