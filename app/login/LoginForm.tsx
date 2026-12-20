"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, KeyRound, Mail } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StreakMilestoneFromStore } from "@/components/dashboard/StreakMilestone";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safeRedirect";
import { countGuestCheckIns, setImportOnSignIn, useStore } from "@/lib/storage";
import { AUTH_ERROR_COPY, classifyAuthError, normalizeOtp, type AuthErrorKind } from "@/lib/auth/errors";

type Step = "email" | "code";
const PENDING_KEY = "steady.login.pending.v1";
const RESEND_SECONDS = 60; // Supabase allows one email per address per 60 s by default
const PENDING_TTL_MS = 60 * 60 * 1000;

interface Pending {
  email: string;
  sentAt: number;
}

function readPending(): Pending | null {
  try {
    const p = JSON.parse(window.sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
    return p && Date.now() - p.sentAt < PENDING_TTL_MS ? p : null;
  } catch {
    return null;
  }
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"), "/");
  const { auth } = useStore();
  const sb = getBrowserSupabase();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKind | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [guestCount, setGuestCount] = useState(0);
  const [importLocal, setImportLocal] = useState(true);

  // Restore an in-progress sign-in (e.g. after a link bounced back here) and read error params.
  useEffect(() => {
    const p = readPending();
    if (p) {
      setEmail(p.email);
      setSentAt(p.sentAt);
      setStep("code");
    }
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const raw = params.get("error") ?? params.get("error_code") ?? hash.get("error_code") ?? hash.get("error");
    if (raw) setError(classifyAuthError(raw, undefined, hash.get("error_description") ?? params.get("error_description") ?? undefined));
    setGuestCount(countGuestCheckIns());
  }, [params]);

  useEffect(() => {
    if (!sentAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  useEffect(() => {
    if (auth === "signed-in") {
      window.sessionStorage.removeItem(PENDING_KEY);
      router.replace(next);
    }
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

  const cooldown = sentAt ? Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000)) : 0;

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (cooldown > 0) return;
    const addr = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    setImportOnSignIn(guestCount > 0 && importLocal);
    const { error } = await sb.auth.signInWithOtp({
      email: addr,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) {
      const kind = classifyAuthError(error.code, error.status, error.message);
      setError(kind === "unknown" ? "send_failed" : kind);
      if (kind !== "rate_limited") return;
    }
    const t = Date.now();
    setEmail(addr);
    setSentAt(t);
    setNow(t);
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ email: addr, sentAt: t } satisfies Pending));
    setStep("code");
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: "email" });
    setBusy(false);
    if (error) {
      const kind = classifyAuthError(error.code, error.status, error.message);
      setError(kind === "unknown" || kind === "other_browser" ? "invalid_code" : kind);
      return;
    }
    window.sessionStorage.removeItem(PENDING_KEY);
    router.replace(next);
  };

  const restart = () => {
    window.sessionStorage.removeItem(PENDING_KEY);
    setStep("email");
    setCode("");
    setError(null);
    setSentAt(null); // the resend countdown belongs to the previous address
  };

  return (
    <div className="mx-auto max-w-md space-y-3">
    <StreakMilestoneFromStore />
    <Card>
      <h1 className="font-display text-2xl tracking-tight">{step === "email" ? "Sign in or create an account" : "Check your email"}</h1>

      {error && (
        <div role="alert" className="mt-4 flex gap-2 rounded-xl border border-coral/40 bg-surface-2 px-3 py-2.5 text-sm" data-testid="auth-error">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden />
          <div>
            <p className="font-medium text-fg">{AUTH_ERROR_COPY[error].title}</p>
            <p className="mt-0.5 text-muted">{AUTH_ERROR_COPY[error].body}</p>
          </div>
        </div>
      )}

      {step === "email" ? (
        <>
          <p className="mt-2 text-sm text-muted">
            No password. We&apos;ll email you a sign-in link and a code. New accounts start with a 14-day trial of Plus; no card
            needed, and the free safety features stay free after it ends.
          </p>
          <form onSubmit={send} className="mt-5 space-y-3">
            <label className="block text-sm font-medium" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2 px-3 py-3 text-base sm:text-sm"
            />
            {guestCount > 0 && (
              <label className="flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm" data-testid="merge-option">
                <input type="checkbox" checked={importLocal} onChange={(e) => setImportLocal(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--accent)]" />
                <span>
                  Add the {guestCount} check-in{guestCount === 1 ? "" : "s"} saved in this browser to my account
                  <span className="block text-xs text-muted">Days already in your account are kept as they are; nothing is overwritten.</span>
                </span>
              </label>
            )}
            <button disabled={busy || cooldown > 0} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent disabled:opacity-60">
              <Mail className="h-4 w-4" aria-hidden />
              {busy ? "Sending…" : cooldown > 0 ? `You can resend in ${cooldown}s` : "Email me a link and code"}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            We sent an email to <span className="break-all text-fg">{email}</span>. Type the code here (most reliable, works even if
            your mail app opens links in its own browser), or open the link on this device.
          </p>
          <form onSubmit={verify} className="mt-5 space-y-3">
            <label className="block text-sm font-medium" htmlFor="code">
              Code from the email
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              enterKeyHint="go"
              required
              value={code}
              onChange={(e) => setCode(normalizeOtp(e.target.value))}
              className="w-full rounded-xl border border-line bg-surface-2 px-3 py-3 text-center font-mono text-xl tracking-[0.35em]"
            />
            <button disabled={busy || code.length < 6} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent disabled:opacity-60">
              <KeyRound className="h-4 w-4" aria-hidden />
              {busy ? "Checking…" : "Sign in"}
            </button>
          </form>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button onClick={() => send()} disabled={busy || cooldown > 0} className="text-muted underline underline-offset-2 disabled:no-underline disabled:opacity-60">
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Send a new email"}
            </button>
            <button onClick={restart} className="text-muted underline underline-offset-2">
              Use a different email
            </button>
          </div>
          <p className="mt-3 text-xs text-faint">Not there? Check spam or promotions. Only the newest email&apos;s code works.</p>
        </>
      )}
      {step === "email" && guestCount === 0 && (
        <p className="mt-5 text-xs text-faint">You don&apos;t need an account to check in. It&apos;s for syncing, reminders and billing.</p>
      )}
    </Card>
    </div>
  );
}
