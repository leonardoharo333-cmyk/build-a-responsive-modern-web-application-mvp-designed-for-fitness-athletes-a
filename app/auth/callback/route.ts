import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safeRedirect";
import { classifyAuthError } from "@/lib/auth/errors";

export const dynamic = "force-dynamic";

const OTP_TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "recovery", "invite", "email_change"];

/**
 * Magic-link landing for the PKCE flow (default template, {{ .ConfirmationURL }}) and the
 * token-hash flow. The recommended template points to /auth/confirm instead, which needs a
 * click, so link scanners in corporate mail can't burn the token. See docs/SETUP.md.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"), "/");
  const toLogin = (kind: string) => NextResponse.redirect(new URL(`/login?error=${kind}&next=${encodeURIComponent(next)}`, url.origin));
  const done = () => NextResponse.redirect(new URL(next, url.origin));

  const sb = await getServerSupabase();
  if (!sb) return NextResponse.redirect(new URL("/", url.origin));

  // Supabase sends failures here as ?error_code=otp_expired&error_description=...
  const upstream = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (upstream) return toLogin(classifyAuthError(upstream, undefined, url.searchParams.get("error_description") ?? undefined));

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let err: { code?: string; status?: number; message?: string } | null = null;
  if (code) {
    ({ error: err } = await sb.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    ({ error: err } = await sb.auth.verifyOtp({ token_hash: tokenHash, type }));
  } else {
    return toLogin("unknown");
  }
  if (!err) return done();

  // Clicked twice, or a scanner used the link but this browser is already signed in: not an error.
  const { data } = await sb.auth.getUser();
  if (data.user) return done();
  const kind = classifyAuthError(err.code, err.status, err.message);
  // A PKCE exchange that fails for any reason other than expiry almost always means the link was
  // opened in a different browser/app from the one that requested it (no code verifier cookie).
  return toLogin(code && kind !== "expired" && kind !== "rate_limited" ? "other_browser" : kind);
}
