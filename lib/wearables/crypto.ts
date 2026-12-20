/**
 * AES-256-GCM for wearable OAuth tokens at rest. Server-only (node:crypto).
 * Format: v<keyVersion>.<iv>.<tag>.<ciphertext>, each part base64url. The database rejects
 * anything else (check constraint), so a plaintext token can't be stored by mistake.
 *
 * WEARABLE_TOKEN_KEY: 32 random bytes, base64 or hex. `openssl rand -base64 32`.
 * Rotation: set WEARABLE_TOKEN_KEY to the new key and WEARABLE_TOKEN_KEY_PREVIOUS to the old one,
 * bump WEARABLE_TOKEN_KEY_VERSION; old rows still decrypt and are re-encrypted on next refresh.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface TokenKeys {
  current: Buffer;
  version: number;
  previous?: Buffer;
}

export function parseKey(raw: string): Buffer | null {
  const s = raw.trim();
  if (!s) return null;
  const buf = /^[0-9a-f]{64}$/i.test(s) ? Buffer.from(s, "hex") : Buffer.from(s, "base64");
  return buf.length === 32 ? buf : null;
}

export function keysFromEnv(env: Record<string, string | undefined> = process.env): TokenKeys | null {
  const current = parseKey(env.WEARABLE_TOKEN_KEY ?? "");
  if (!current) return null;
  const version = Number(env.WEARABLE_TOKEN_KEY_VERSION ?? "1");
  const previous = parseKey(env.WEARABLE_TOKEN_KEY_PREVIOUS ?? "") ?? undefined;
  return { current, version: Number.isInteger(version) && version > 0 ? version : 1, previous };
}

const b64u = (b: Buffer) => b.toString("base64url");

export function encryptToken(plain: string, keys: TokenKeys, aad = ""): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keys.current, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v${keys.version}.${b64u(iv)}.${b64u(c.getAuthTag())}.${b64u(ct)}`;
}

/** Throws on a wrong key, tampered value or wrong AAD (e.g. a token copied to another user's row). */
export function decryptToken(enc: string, keys: TokenKeys, aad = ""): string {
  const m = /^v(\d+)\.([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(enc);
  if (!m) throw new Error("Malformed encrypted token");
  const version = Number(m[1]);
  const key = version === keys.version ? keys.current : keys.previous;
  if (!key) throw new Error(`No key for token version ${version}`);
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(m[2], "base64url"));
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(m[3], "base64url"));
  return Buffer.concat([d.update(Buffer.from(m[4], "base64url")), d.final()]).toString("utf8");
}
