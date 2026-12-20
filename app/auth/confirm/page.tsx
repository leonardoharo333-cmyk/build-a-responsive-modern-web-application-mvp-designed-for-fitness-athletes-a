import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmSignIn } from "./ConfirmSignIn";

export const metadata: Metadata = { title: "Confirm sign-in · Steady", robots: { index: false } };

export default function ConfirmPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-48 max-w-md animate-pulse rounded-card bg-surface" />}>
      <ConfirmSignIn />
    </Suspense>
  );
}
