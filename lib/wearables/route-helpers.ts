import "server-only";
import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/env";
import { OAUTH_PROVIDERS, type OAuthProvider } from "./providers";
import { isProviderEnabled } from "./flags";

export const STATE_COOKIE = "steady_wearable_oauth";

export function asProvider(v: string): OAuthProvider | null {
  return (OAUTH_PROVIDERS as string[]).includes(v) ? (v as OAuthProvider) : null;
}

/** 404 for unknown or switched-off providers, so disabled integrations don't advertise themselves. */
export function enabledProvider(v: string): OAuthProvider | null {
  const p = asProvider(v);
  return p && isProviderEnabled(p) ? p : null;
}

export const redirectUri = (p: OAuthProvider, request: Request) => `${siteOrigin(request)}/api/wearables/${p}/callback`;

export function backToSettings(request: Request, result: string) {
  const res = NextResponse.redirect(`${siteOrigin(request)}/settings?wearable=${encodeURIComponent(result)}#wearables`, 303);
  res.cookies.delete(STATE_COOKIE);
  return res;
}
