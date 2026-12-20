import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · Steady" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 max-w-md animate-pulse rounded-card bg-surface" />}>
      <LoginForm />
    </Suspense>
  );
}
