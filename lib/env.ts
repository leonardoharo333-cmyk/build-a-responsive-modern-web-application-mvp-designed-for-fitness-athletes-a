/**
 * Feature switches derived from environment variables.
 * Missing variables never crash the app: each integration turns itself off and the
 * app falls back to demo mode (data in this browser only).
 *
 * NEXT_PUBLIC_* values are inlined at build time, so changing them needs a redeploy.
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, ""),
  priceLabel: process.env.NEXT_PUBLIC_PRICE_LABEL ?? "",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
  peerRooms: process.env.NEXT_PUBLIC_PEER_ROOMS_ENABLED ?? "",
};

/**
 * Peer recovery rooms. OFF by default: only switch on once someone is actually moderating
 * reports (docs/SETUP.md, "Peer rooms"). Needs Supabase; a no-op in demo mode.
 */
export const isPeerRoomsEnabled = /^(1|true|on)$/i.test(publicEnv.peerRooms.trim());

/** Plus list price shown before checkout. Keep it equal to the Stripe price (STRIPE_PRICE_ID). */
export const DEFAULT_PLUS_PRICE_LABEL = "$9.99/mo";
export const PLUS_PRICE_LABEL = publicEnv.priceLabel.trim() || DEFAULT_PLUS_PRICE_LABEL;

/** Placeholder until NEXT_PUBLIC_SUPPORT_EMAIL is set; legal pages show a setup notice meanwhile. */
export const SUPPORT_EMAIL = publicEnv.supportEmail.trim() || "support@example.com";
export const isSupportEmailConfigured = Boolean(publicEnv.supportEmail.trim());

/**
 * Coach stays "In development" until the roster/sharing feature actually exists, even if
 * STRIPE_COACH_PRICE_ID is set: selling a tier whose main feature isn't built would be a refund
 * problem. Flip this in code (not env) when the feature ships.
 */
export const COACH_FOR_SALE = false;

export const isSupabaseConfigured = Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey);

/** Server-only. Never import this from a client component. */
export function serverEnv() {
  return {
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    stripePriceId: process.env.STRIPE_PRICE_ID ?? "",
    resendApiKey: process.env.RESEND_API_KEY ?? "",
    reminderFromEmail: process.env.REMINDER_FROM_EMAIL ?? "",
    cronSecret: process.env.CRON_SECRET ?? "",
  };
}

export function isStripeConfigured(): boolean {
  const e = serverEnv();
  return Boolean(isSupabaseConfigured && e.stripeSecretKey && e.stripePriceId && e.supabaseServiceRoleKey);
}

/** Absolute site origin for links in emails and Stripe redirects. */
export function siteOrigin(request?: Request): string {
  if (publicEnv.siteUrl) return publicEnv.siteUrl;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (request) return new URL(request.url).origin;
  return "http://localhost:3000";
}
