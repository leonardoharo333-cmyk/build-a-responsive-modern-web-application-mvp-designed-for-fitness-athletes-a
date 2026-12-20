import type { ReactNode } from "react";
import { isSupportEmailConfigured, SUPPORT_EMAIL } from "@/lib/env";

export const LEGAL_UPDATED = "20 December 2026";

/** Shared layout for policy pages. Shows a setup notice until a real support address is configured. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed">
      {!isSupportEmailConfigured && (
        <p role="note" className="rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-fg" data-testid="legal-template-note">
          Template for the site owner: set NEXT_PUBLIC_SUPPORT_EMAIL to a monitored inbox and have these policies reviewed for your
          location before taking payments.
        </p>
      )}
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-faint">Last updated {LEGAL_UPDATED}</p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">{title}</h1>
        <p className="mt-2 text-muted">{intro}</p>
      </header>
      {children}
      <p className="border-t border-line pt-4 text-muted">
        Questions? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
          {SUPPORT_EMAIL}
        </a>
        . We aim to reply within 2 working days.
      </p>
    </article>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <div className="space-y-2 text-muted [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </section>
  );
}
