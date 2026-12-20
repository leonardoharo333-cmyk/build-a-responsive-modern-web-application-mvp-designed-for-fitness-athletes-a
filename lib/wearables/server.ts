import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, WearableConnectionRow } from "@/lib/supabase/database.types";
import { addDays, todayISO } from "@/lib/dates";
import { decryptToken, encryptToken, keysFromEnv } from "./crypto";
import { providerEnv } from "./flags";
import { fetchDaily, refreshTokens, type OAuthProvider, type TokenSet } from "./providers";

type Admin = SupabaseClient<Database>;
/** Binds a ciphertext to its owner and provider, so a token copied into another row won't decrypt. */
const aad = (userId: string, p: OAuthProvider) => `${userId}:${p}`;

export async function saveConnection(admin: Admin, userId: string, p: OAuthProvider, t: TokenSet, providerUserId: string) {
  const keys = keysFromEnv();
  if (!keys) throw new Error("WEARABLE_TOKEN_KEY is not set");
  const { error } = await admin.from("wearable_connections").upsert(
    {
      user_id: userId,
      provider: p,
      provider_user_id: providerUserId,
      status: "active",
      scopes: (t.scope ?? "").split(/[\s,]+/).filter(Boolean),
      access_token_enc: encryptToken(t.access_token, keys, aad(userId, p)),
      refresh_token_enc: t.refresh_token ? encryptToken(t.refresh_token, keys, aad(userId, p)) : null,
      token_key_version: keys.version,
      token_expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null,
      last_error: null,
    },
    { onConflict: "user_id,provider" },
  );
  if (error) throw new Error(`Couldn't save the connection (${error.code ?? "db"})`);
}

/** A usable access token, refreshing (and re-encrypting) when it's within 2 minutes of expiry. */
export async function accessTokenFor(admin: Admin, conn: WearableConnectionRow, f: typeof fetch = fetch): Promise<string> {
  const keys = keysFromEnv();
  if (!keys) throw new Error("WEARABLE_TOKEN_KEY is not set");
  const p = conn.provider;
  const expires = conn.token_expires_at ? Date.parse(conn.token_expires_at) : Infinity;
  if (expires - Date.now() > 120_000) return decryptToken(conn.access_token_enc, keys, aad(conn.user_id, p));
  if (!conn.refresh_token_enc) throw Object.assign(new Error("expired"), { reauth: true });
  const env = providerEnv(p);
  try {
    const t = await refreshTokens(p, decryptToken(conn.refresh_token_enc, keys, aad(conn.user_id, p)), env.clientId, env.clientSecret, f);
    await saveConnection(admin, conn.user_id, p, { ...t, refresh_token: t.refresh_token ?? decryptToken(conn.refresh_token_enc, keys, aad(conn.user_id, p)) }, conn.provider_user_id ?? "");
    return t.access_token;
  } catch (e) {
    throw Object.assign(e instanceof Error ? e : new Error("refresh failed"), { reauth: true });
  }
}

export interface SyncResult {
  ok: boolean;
  days: number;
  error?: string;
}

/** Pull the last `days` days and upsert one row per day for this provider. Idempotent. */
export async function syncConnection(admin: Admin, conn: WearableConnectionRow, days = 14, f: typeof fetch = fetch): Promise<SyncResult> {
  const end = todayISO();
  const start = addDays(end, -(days - 1));
  try {
    const token = await accessTokenFor(admin, conn, f);
    const rows = await fetchDaily(conn.provider, token, start, end, f);
    if (rows.length) {
      const { error } = await admin
        .from("wearable_daily_metrics")
        .upsert(rows.map((r) => ({ ...r, user_id: conn.user_id, provider: conn.provider, sleep_score: null })), { onConflict: "user_id,date,provider" });
      if (error) throw new Error(`db ${error.code ?? ""}`.trim());
    }
    await admin.from("wearable_connections").update({ last_synced_at: new Date().toISOString(), last_error: null, status: "active" }).eq("id", conn.id);
    return { ok: true, days: rows.length };
  } catch (e) {
    const reauth = (e as { reauth?: boolean; status?: number }).reauth || (e as { status?: number }).status === 401;
    const msg = reauth ? "Please reconnect: access expired or was revoked." : "Sync failed. We'll try again on the next update.";
    await admin.from("wearable_connections").update({ last_error: msg, status: reauth ? "needs_reauth" : "error" }).eq("id", conn.id);
    return { ok: false, days: 0, error: msg };
  }
}

/** Webhook entry: find the connection by the provider's user id, debounce, then pull fresh data. */
export async function syncByProviderUser(admin: Admin, p: OAuthProvider, providerUserId: string): Promise<SyncResult | null> {
  const { data: conn } = await admin.from("wearable_connections").select("*").eq("provider", p).eq("provider_user_id", providerUserId).maybeSingle();
  if (!conn || conn.status === "revoked") return null;
  if (conn.last_synced_at && Date.now() - Date.parse(conn.last_synced_at) < 60_000) return { ok: true, days: 0 };
  return syncConnection(admin, conn, 3);
}
