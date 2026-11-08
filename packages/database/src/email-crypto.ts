import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Email addresses are stored encrypted (AES-256-GCM) so a leaked database does not expose them. Because
 * every encryption uses a fresh random IV, the ciphertext cannot be compared or made unique; lookups and
 * uniqueness use `emailHash`, a keyed HMAC-SHA256 "blind index" of the normalized address.
 *
 * Both keys derive from one master secret, EMAIL_ENCRYPTION_KEY (base64 of at least 32 random bytes):
 *   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 * Losing or changing that key makes every stored email unreadable and every lookup fail, so back it up.
 */
const PREFIX = "enc:v1:";
const AAD = Buffer.from("peregrine.email.v1");

// Development and tests get a fixed key so nothing has to be configured; everything else must set a real one.
const insecureDevelopmentKey = Buffer.alloc(32, "peregrine-insecure-development-key");

type Keys = { encryption: Buffer; hash: Buffer };
const derived = new Map<string, Keys>();

function derive(secret: Buffer): Keys {
  const key = (info: string) => Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), info, 32));
  return { encryption: key("peregrine.email.encryption"), hash: key("peregrine.email.blind-index") };
}

function keys(): Keys {
  const master = process.env.EMAIL_ENCRYPTION_KEY;
  if (!master) {
    // Decided on every call, so a production process can never keep using a cached development key.
    if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") return derive(insecureDevelopmentKey);
    throw new Error("EMAIL_ENCRYPTION_KEY is not set. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"");
  }
  const cached = derived.get(master);
  if (cached) return cached;
  const secret = Buffer.from(master, "base64");
  if (secret.byteLength < 32) throw new Error("EMAIL_ENCRYPTION_KEY must be base64 of at least 32 bytes.");
  const fresh = derive(secret);
  derived.set(master, fresh);
  return fresh;
}

/** The form lookups use: surrounding spaces and letter case never make two addresses differ. */
export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isEncryptedEmail(value: string) {
  return value.startsWith(PREFIX);
}

export function encryptEmail(email: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys().encryption, iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(email, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Reads a stored value. Values without the prefix are rows not yet backfilled and are returned unchanged. */
export function decryptEmail(stored: string) {
  if (!isEncryptedEmail(stored)) return stored;
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", keys().encryption, raw.subarray(0, 12));
  decipher.setAAD(AAD);
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

/** Deterministic, keyed lookup value for an email address. Use this, never the encrypted column, to find rows. */
export function emailHash(email: string) {
  return createHmac("sha256", keys().hash).update(normalizeEmail(email)).digest("hex");
}

/** Both columns to write together. Spread it into an insert or update: `{ ...emailColumns(email), name }`. */
export function emailColumns(email: string) {
  const normalized = normalizeEmail(email);
  return { email: normalized, emailHash: emailHash(normalized) };
}
