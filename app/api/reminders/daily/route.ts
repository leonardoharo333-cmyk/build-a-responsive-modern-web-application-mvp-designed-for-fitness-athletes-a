import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv, siteOrigin } from "@/lib/env";
import { getMailer } from "@/lib/mailer";
import { runDailyReminders, type RunProfile } from "@/lib/reminders/run";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Hourly job: emails users whose reminder time has arrived in their own timezone and who
 * haven't checked in for their local date. Auth: `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron sends this automatically). `?dryRun=1` reports without sending.
 */
async function handle(request: Request) {
  const secret = serverEnv().cronSecret;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!authorized(request, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });

  const dryRun = new URL(request.url).searchParams.get("dryRun") === "1";
  const summary = await runDailyReminders({
    now: new Date(),
    dryRun,
    siteUrl: siteOrigin(request),
    mailer: getMailer(),
    async listOptedIn() {
      const out: RunProfile[] = [];
      const page = 1000;
      for (let from = 0; ; from += page) {
        const { data, error } = await admin
          .from("profiles")
          .select(
            "id,email,vibe,reminder_enabled,reminder_channel,reminder_time_local,reminder_days,quiet_hours_start,quiet_hours_end,timezone,last_reminded_on,subscription_status,trial_ends_at,plan_tier,billing_paused,pause_resumes_at,cancel_at_period_end,current_period_end",
          )
          .eq("reminder_enabled", true)
          .eq("reminder_channel", "email")
          .order("id")
          .range(from, from + page - 1);
        if (error) throw new Error(error.message);
        out.push(...(data as RunProfile[]));
        if (data.length < page) return out;
      }
    },
    async existingCheckIns(pairs) {
      const done = new Set<string>();
      const dates = [...new Set(pairs.map((p) => p.date))];
      const ids = [...new Set(pairs.map((p) => p.userId))];
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await admin.from("check_ins").select("user_id,date").in("user_id", ids.slice(i, i + 200)).in("date", dates);
        if (error) throw new Error(error.message);
        data.forEach((r) => done.add(`${r.user_id}|${r.date}`));
      }
      return done;
    },
    async markReminded(userId, localDate) {
      const { error } = await admin.from("profiles").update({ last_reminded_on: localDate }).eq("id", userId);
      if (error) throw new Error(error.message);
    },
  });
  console.info("[reminders]", JSON.stringify(summary));
  return NextResponse.json(summary);
}

export const GET = handle;
export const POST = handle;
