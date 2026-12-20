"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { classifyAuthError } from "@/lib/auth/errors";

/**
 * Supabase reports failed email links in the URL *fragment* (#error_code=otp_expired…), which the
 * server never sees, and lands on the Site URL when a redirect URL isn't allow-listed. Catch that
 * anywhere and send the user to /login with a readable explanation instead of a silent bounce.
 */
export function AuthHashErrors() {
  const router = useRouter();
  useEffect(() => {
    if (!window.location.hash.includes("error")) return;
    const h = new URLSearchParams(window.location.hash.slice(1));
    const code = h.get("error_code") ?? h.get("error");
    if (!code || window.location.pathname === "/login") return;
    const kind = classifyAuthError(code, undefined, h.get("error_description") ?? undefined);
    router.replace(`/login?error=${kind}`);
  }, [router]);
  return null;
}
