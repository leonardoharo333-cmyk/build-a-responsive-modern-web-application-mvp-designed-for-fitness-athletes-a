import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-line print:hidden">
      <div className="mx-auto max-w-6xl px-4 py-6 text-xs leading-relaxed text-faint sm:px-6">
        <p>
          Steady provides training-load and recovery <em>awareness</em> only. It does not diagnose overtraining syndrome,
          RED-S, injuries, illness or any medical or mental-health condition, and it is not a substitute for professional care.
          Flags are simple rules, explained on{" "}
          <Link href="/method" className="underline hover:text-muted">
            How it works
          </Link>
          . Signed out, your check-ins stay in this browser; signed in on Plus or the trial, they sync to your account.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4">
          <Link href="/pricing" className="underline hover:text-muted">
            Pricing
          </Link>
          <Link href="/summary" className="underline hover:text-muted">
            Coach / clinician summary
          </Link>
          <Link href="/settings" className="underline hover:text-muted">
            Account
          </Link>
        </p>
      </div>
    </footer>
  );
}
