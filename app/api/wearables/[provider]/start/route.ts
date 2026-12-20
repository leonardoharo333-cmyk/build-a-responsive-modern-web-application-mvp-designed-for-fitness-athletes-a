import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api/auth";
import { getSessionUser } from "@/lib/supabase/server";
import { authorizeUrl } from "@/lib/wearables/providers";
import { providerEnv } from "@/lib/wearables/flags";
import { enabledProvider, redirectUri, STATE_COOKIE } from "@/lib/wearables/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET → redirect to the vendor's consent screen. A random state in an httpOnly cookie blocks CSRF. */
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = enabledProvider((await params).provider);
  if (!p) return jsonError(404, "Not available.");
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=/settings`, request.url), 303);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(p, providerEnv(p).clientId, redirectUri(p, request), state), 303);
  res.cookies.set(STATE_COOKIE, `${p}.${user.id}.${state}`, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/wearables",
    maxAge: 600,
  });
  return res;
}
