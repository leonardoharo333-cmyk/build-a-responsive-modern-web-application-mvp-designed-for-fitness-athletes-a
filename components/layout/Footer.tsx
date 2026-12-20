import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-line">
      <div className="mx-auto max-w-6xl px-4 py-6 text-xs leading-relaxed text-faint sm:px-6">
        <p>
          Steady provides training-load and recovery <em>awareness</em> only. It does not diagnose overtraining syndrome,
          RED-S, injuries, illness or any medical or mental-health condition, and it is not a substitute for professional care.
          Flags are simple rules, explained on{" "}
          <Link href="/method" className="underline hover:text-muted">
            How it works
          </Link>
          . Your data stays in this browser (localStorage).
        </p>
      </div>
    </footer>
  );
}
