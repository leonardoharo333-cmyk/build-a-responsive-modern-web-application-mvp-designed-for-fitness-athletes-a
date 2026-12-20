import "server-only";
import { isSupabaseConfigured, serverEnv } from "@/lib/env";
import { keysFromEnv } from "./crypto";
import type { OAuthProvider } from "./providers";

/**
 * A provider is live only when ALL of these are set: its feature flag (=1/true), its OAuth
 * client id + secret, WEARABLE_TOKEN_KEY (valid 32-byte key) and the Supabase service role.
 * Off by default. Nothing here is reachable until you turn it on.
 */
export function providerEnv(p: OAuthProvider) {
  const P = p.toUpperCase();
  return {
    flag: /^(1|true|on)$/i.test(process.env[`WEARABLES_${P}_ENABLED`] ?? ""),
    clientId: process.env[`${P}_CLIENT_ID`] ?? "",
    clientSecret: process.env[`${P}_CLIENT_SECRET`] ?? "",
    /** Oura only: the verification token you chose when creating the webhook subscription. */
    webhookVerificationToken: process.env[`${P}_WEBHOOK_VERIFICATION_TOKEN`] ?? "",
  };
}

export function isProviderEnabled(p: OAuthProvider): boolean {
  const e = providerEnv(p);
  return Boolean(e.flag && e.clientId && e.clientSecret && keysFromEnv() && isSupabaseConfigured && serverEnv().supabaseServiceRoleKey);
}
