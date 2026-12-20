import { NextResponse } from "next/server";
import { jsonError, requireUserProfile } from "@/lib/api/auth";
import { getStripe, priceIds } from "@/lib/stripe/server";
import { subscriptionToPatch } from "@/lib/stripe/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "pause" | "resume" | "downgrade" | "keep";

/**
 * POST { action, months? }
 *   pause      Off-season pause for 1–3 months (Stripe pause_collection, invoices voided).
 *              The account uses the free tier meanwhile; history is kept.
 *   resume     End a pause now.
 *   downgrade  Move to the free tier at the end of the paid period (cancel at period end).
 *   keep       Undo a scheduled downgrade.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!stripe) return jsonError(503, "Billing isn't configured on this deployment.");
  const ctx = await requireUserProfile(request);
  if ("error" in ctx) return ctx.error;
  const { profile, admin } = ctx;
  if (!profile.stripe_subscription_id) return jsonError(400, "There's no subscription to change.");

  const body = (await request.json().catch(() => ({}))) as { action?: Action; months?: number };
  let params: Parameters<typeof stripe.subscriptions.update>[1];
  switch (body.action) {
    case "pause": {
      const months = Math.min(3, Math.max(1, Math.round(Number(body.months) || 1)));
      const resumes = new Date();
      resumes.setMonth(resumes.getMonth() + months);
      params = { pause_collection: { behavior: "void", resumes_at: Math.floor(resumes.getTime() / 1000) } };
      break;
    }
    case "resume":
      params = { pause_collection: "" };
      break;
    case "downgrade":
      params = { cancel_at_period_end: true };
      break;
    case "keep":
      params = { cancel_at_period_end: false };
      break;
    default:
      return jsonError(400, "Unknown action.");
  }

  const sub = await stripe.subscriptions.update(profile.stripe_subscription_id, params);
  // Reflect the change immediately; the webhook will confirm the same values.
  const patch = subscriptionToPatch(sub, priceIds().coach);
  await admin.from("profiles").update(patch).eq("id", profile.id);
  return NextResponse.json({ ok: true, ...patch });
}
