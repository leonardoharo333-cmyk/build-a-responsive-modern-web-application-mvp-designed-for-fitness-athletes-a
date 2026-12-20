"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { KeyRound, Mail } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safeRedirect";
import { useStore } from "@/lib/storage";

type Step = "email" | "code";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"), "/");
  const linkError = params.get("error");
  const { auth } = useStore();
  const sb = getBrowserSupabase();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError ? "That sign-in link has expired or was already used. Request a new one below." : null);

  useEffect(() => {
    if (auth === "signed-in") router.replace(next);
  }, [auth, next, router]);

  if (!sb) {
    return (
      <Card className="mx-auto max-w-md">
        <h1 className="font-display text-2xl tracking-tight">Accounts aren&apos;t switched on here</h1>
        <p className="mt-2 text-sm text-muted">
          This deployment runs in demo mode: everything works, and your check-ins stay in this browser. Sign-in appears once the
          site owner connects Supabase (see docs/SETUP.md).
        </p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium underline underline-offset-2">
          Back to the dashboard
        </Link>
      </Card>
    );
  }

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many requests. Wait a minute, then try again." : "We couldn't send the email. Check the address and try again.");
      return;
    }
    setStep("code");
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) {
      setError("That code didn't work. It may have expired; you can request a new one.");
      return;
    }
    router.replace(next);
  };

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="font-display text-2xl tracking-tight">{step === "email" ? "Sign in or create an account" : "Check your email"}</h1>
      {step === "email" ? (
        <>
          <p className="mt-2 text-sm text-muted">
            No password. We&apos;ll email you a sign-in link and a 6-digit code. New accounts start with a 14-day trial of Plus;
            no card needed, and the free safety features stay free after it ends.
          </p>
          <form onSubmit={sendLink} className="mt-5 space-y-3">
            <label className="block text-sm font-medium" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm"
            />
            <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent disabled:opacity-60">
              <Mail className="h-4 w-4" aria-hidden />
              {busy ? "Sending…" : "Email me a link"}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            We sent a link to <span className="text-fg">{email}</span>. Open it on this device, or type the 6-digit code from the
            same email.
          </p>
          <form onSubmit={verify} className="mt-5 space-y-3">
            <label className="block text-sm font-medium" htmlFor="code">
              6-digit code
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em]"
            />
            <button disabled={busy || code.length !== 6} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent disabled:opacity-60">
              <KeyRound className="h-4 w-4" aria-hidden />
              {busy ? "Checking…" : "Sign in"}
            </button>
          </form>
          <button onClick={() => setStep("email")} className="mt-3 text-sm text-muted underline underline-offset-2">
            Use a different email or resend
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-coral/40 bg-surface-2 px-3 py-2 text-sm text-fg">
          {error}
        </p>
      )}
      <p className="mt-5 text-xs text-faint">
        Check-ins you saved in this browser before signing in can be added to your account afterwards.
      </p>
    </Card>
  );
}
