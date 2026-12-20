"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { LogIn } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safeRedirect";
import { classifyAuthError } from "@/lib/auth/errors";

const TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "invite", "email_change"];

/**
 * Token-hash landing. Verification happens on a button press, not on page load, because
 * mail security scanners open links automatically and would otherwise use up the one-time token.
 * Works in any browser (no PKCE verifier needed).
 */
export function ConfirmSignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const tokenHash = params.get("token_hash");
  const rawType = params.get("type") as EmailOtpType | null;
  const type = rawType && TYPES.includes(rawType) ? rawType : "email";
  const next = safeNextPath(params.get("next"), "/");
  const [busy, setBusy] = useState(false);
  const sb = getBrowserSupabase();

  const go = async () => {
    if (!sb || !tokenHash) return router.replace(`/login?error=unknown&next=${encodeURIComponent(next)}`);
    setBusy(true);
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return router.replace(next);
    const { data } = await sb.auth.getUser();
    if (data.user) return router.replace(next);
    router.replace(`/login?error=${classifyAuthError(error.code, error.status, error.message)}&next=${encodeURIComponent(next)}`);
  };

  return (
    <Card className="mx-auto max-w-md text-center">
      <h1 className="font-display text-2xl tracking-tight">Finish signing in</h1>
      <p className="mt-2 text-sm text-muted">One tap to confirm it&apos;s you. You&apos;ll be signed in on this browser.</p>
      <button
        onClick={go}
        disabled={busy}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" aria-hidden />
        {busy ? "Signing in…" : "Continue to Steady"}
      </button>
    </Card>
  );
}
