/**
 * Sign-in error codes → plain, actionable copy. Codes come from our own callback
 * (?error=...) or from Supabase (error_code in the query or #fragment, or AuthError.code).
 */
export type AuthErrorKind = "expired" | "other_browser" | "rate_limited" | "redirect_not_allowed" | "invalid_code" | "send_failed" | "unknown";

export const AUTH_ERROR_COPY: Record<AuthErrorKind, { title: string; body: string }> = {
  expired: {
    title: "That link or code has expired",
    body: "Sign-in links and codes work once and expire after a while. Send a new one below; the newest email is the one that works.",
  },
  other_browser: {
    title: "The link opened in a different browser",
    body: "Links only work in the browser where you asked for them (your mail app may have used its own browser). Go back to that tab and type the code from the email, or request a new link here.",
  },
  rate_limited: {
    title: "Too many emails in a short time",
    body: "To protect your inbox, sign-in emails are rate-limited. Wait a minute, then try again. Your last email's code still works if it's recent.",
  },
  redirect_not_allowed: {
    title: "This site's sign-in link isn't set up yet",
    body: "The link couldn't bring you back here. Use the code from the email instead. (Site owner: add this site's /auth/callback URL to Supabase's redirect URLs, see docs/SETUP.md.)",
  },
  invalid_code: {
    title: "That code didn't match",
    body: "Check you're using the code from the most recent email, for the same address. You can paste it, spaces are fine.",
  },
  send_failed: {
    title: "We couldn't send the email",
    body: "Check the address for typos and try again. If it keeps failing, the site's email sending may be misconfigured.",
  },
  unknown: {
    title: "Sign-in didn't complete",
    body: "Please try again. If you have the email open, typing the code is the most reliable option.",
  },
};

/** Map Supabase / callback codes to a kind. Accepts AuthError.code, error_code params, or our own codes. */
export function classifyAuthError(code: string | null | undefined, status?: number, message?: string): AuthErrorKind {
  const c = (code ?? "").toLowerCase();
  const m = (message ?? "").toLowerCase();
  if (status === 429 || c.includes("rate_limit") || c === "rate_limited" || m.includes("rate limit")) return "rate_limited";
  if (c === "otp_expired" || c === "expired" || c === "flow_state_expired" || m.includes("expired")) return "expired";
  if (c === "bad_code_verifier" || c === "flow_state_not_found" || c === "other_browser" || m.includes("code verifier")) return "other_browser";
  if (c === "redirect_not_allowed") return "redirect_not_allowed";
  if (c === "invalid_code" || c === "otp_invalid" || m.includes("invalid") || m.includes("token has")) return c === "otp_invalid" || c === "invalid_code" ? "invalid_code" : "expired";
  if (c === "send_failed") return "send_failed";
  return "unknown";
}

/** Supabase email codes are 6 digits by default but configurable up to 10. */
export function normalizeOtp(input: string): string {
  return input.replace(/\D/g, "").slice(0, 10);
}
