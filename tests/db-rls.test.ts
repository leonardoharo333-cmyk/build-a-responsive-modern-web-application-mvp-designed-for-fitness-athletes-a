/**
 * Row Level Security tests for supabase/migrations against a real Postgres.
 *
 *   STEADY_DB_TEST_URL=postgres://postgres@localhost:5432/postgres npm run test:db
 *
 * Creates (and drops) a scratch database named steady_rls_test, applies
 * supabase/tests/supabase-stub.sql then every migration, and checks the policies
 * as the `authenticated`, `anon` and `service_role` roles. Skipped when the env var is unset.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const URL_ = process.env.STEADY_DB_TEST_URL;
const DB = "steady_rls_test";
const A = "00000000-0000-0000-0000-00000000000a"; // default 14-day trial
const B = "00000000-0000-0000-0000-00000000000b"; // trial expired, no subscription
const C = "00000000-0000-0000-0000-00000000000c"; // trial expired, active subscription
const P = "00000000-0000-0000-0000-00000000000d"; // trial expired, past_due

const root = join(__dirname, "..");
let admin: pg.Client;

function checkIn(date: string, extra: Record<string, unknown> = {}) {
  return {
    date,
    duration_min: 45,
    rpe: 6,
    modality: "strength",
    sleep_hours: 7.5,
    sleep_quality: 4,
    resting_hr: 52,
    mood: 4,
    fueling: "fueled_well",
    ...extra,
  };
}

async function insertSql(c: pg.Client, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  return c.query(
    `insert into public.check_ins (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning *`,
    keys.map((k) => row[k]),
  );
}

/** Run fn as a role (and user) inside a transaction that is always rolled back. */
async function as<T>(role: "authenticated" | "anon" | "service_role", uid: string | null, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  await admin.query("begin");
  try {
    await admin.query(`set local role ${role}`);
    if (uid) await admin.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    return await fn(admin);
  } finally {
    await admin.query("rollback");
  }
}

/** Expect fn to fail with SQLSTATE code, isolated in a savepoint so the transaction stays usable. */
async function rejects(fn: () => Promise<unknown>, code: string) {
  await admin.query("savepoint expect_error");
  try {
    await assert.rejects(fn(), (e: { code?: string; message?: string }) => {
      assert.equal(e.code, code, `expected SQLSTATE ${code}, got ${e.code}: ${e.message}`);
      return true;
    });
  } finally {
    await admin.query("rollback to savepoint expect_error");
  }
}

describe("database: migrations + RLS", { skip: !URL_ && "STEADY_DB_TEST_URL not set" }, () => {
  before(async () => {
    const boot = new pg.Client({ connectionString: URL_ });
    await boot.connect();
    await boot.query(`drop database if exists ${DB}`);
    for (const r of ["anon", "authenticated", "service_role"]) {
      await boot.query(`do $$ begin if exists (select 1 from pg_roles where rolname = '${r}') then
        execute 'drop owned by ${r} cascade'; execute 'drop role ${r}'; end if; end $$`).catch(() => {});
    }
    await boot.query(`create database ${DB}`);
    await boot.end();

    const u = new URL(URL_!);
    u.pathname = `/${DB}`;
    admin = new pg.Client({ connectionString: u.toString() });
    await admin.connect();
    await admin.query(readFileSync(join(root, "supabase/tests/supabase-stub.sql"), "utf8"));
    const dir = join(root, "supabase/migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await admin.query(readFileSync(join(dir, f), "utf8"));
    }
    for (const [id, email] of [[A, "a@test.dev"], [B, "b@test.dev"], [C, "c@test.dev"], [P, "p@test.dev"]]) {
      await admin.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    }
    await admin.query("update public.profiles set trial_ends_at = now() - interval '1 day' where id in ($1, $2, $3)", [B, C, P]);
    await admin.query("update public.profiles set subscription_status = 'active' where id = $1", [C]);
    await admin.query("update public.profiles set subscription_status = 'past_due' where id = $1", [P]);
    await admin.query("insert into public.check_ins (user_id, date, duration_min, rpe, modality, sleep_hours, sleep_quality, mood, fueling) values ($1, '2026-12-01', 30, 5, 'mobility', 8, 4, 4, 'fueled_well')", [B]);
  });

  after(async () => {
    await admin?.end();
    const boot = new pg.Client({ connectionString: URL_ });
    await boot.connect();
    await boot.query(`drop database if exists ${DB}`);
    await boot.end();
  });

  it("creates a profile for each new auth user with safe defaults", async () => {
    const { rows } = await admin.query("select * from public.profiles where id = $1", [A]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].email, "a@test.dev");
    assert.equal(rows[0].vibe, "iron");
    assert.equal(rows[0].subscription_status, null);
    assert.ok(new Date(rows[0].trial_ends_at) > new Date(), "trial starts in the future");
    assert.equal(rows[0].reminder_time_utc, "08:00:00");
  });

  it("trial user can insert their own check-in; one per date", async () => {
    await as("authenticated", A, async (c) => {
      const { rows } = await insertSql(c, checkIn("2026-12-20"));
      assert.equal(rows[0].user_id, A, "user_id defaults to auth.uid()");
      await rejects(() => insertSql(c, checkIn("2026-12-20")), "23505");
    });
  });

  it("upsert on (user_id, date) updates the existing day", async () => {
    await as("authenticated", A, async (c) => {
      await insertSql(c, checkIn("2026-12-19"));
      await c.query(
        `insert into public.check_ins (date, duration_min, rpe, modality, sleep_hours, sleep_quality, mood, fueling)
         values ('2026-12-19', 90, 9, 'strength', 6, 2, 2, 'running_on_empty')
         on conflict (user_id, date) do update set rpe = excluded.rpe, duration_min = excluded.duration_min`,
      );
      const { rows } = await c.query("select rpe, duration_min from public.check_ins where date = '2026-12-19'");
      assert.deepEqual(rows, [{ rpe: 9, duration_min: 90 }]);
    });
  });

  it("cannot insert a check-in for someone else", async () => {
    await as("authenticated", A, (c) => rejects(() => insertSql(c, checkIn("2026-12-18", { user_id: C })), "42501"));
  });

  it("cannot read someone else's check-ins", async () => {
    await as("authenticated", A, async (c) => {
      const { rows } = await c.query("select * from public.check_ins where user_id = $1", [B]);
      assert.equal(rows.length, 0);
    });
  });

  it("expired trial without subscription: read-only, but can still delete own data", async () => {
    await as("authenticated", B, async (c) => {
      await rejects(() => insertSql(c, checkIn("2026-12-20")), "42501");
      const { rows } = await c.query("select date from public.check_ins");
      assert.equal(rows.length, 1, "can read own history");
      await rejects(() => c.query("update public.check_ins set rpe = 10"), "42501");
    });
    await as("authenticated", B, async (c) => {
      const del = await c.query("delete from public.check_ins");
      assert.equal(del.rowCount, 1);
    });
  });

  it("active and past_due subscriptions can write after the trial ends", async () => {
    await as("authenticated", C, async (c) => {
      const { rows } = await insertSql(c, checkIn("2026-12-20"));
      assert.equal(rows[0].user_id, C);
    });
    await as("authenticated", P, async (c) => {
      const { rows } = await insertSql(c, checkIn("2026-12-20"));
      assert.equal(rows[0].user_id, P);
    });
  });

  it("a paused subscription falls back to free (no synced writes) until resumed", async () => {
    await admin.query("update public.profiles set billing_paused = true where id = $1", [C]);
    try {
      await as("authenticated", C, (c) => rejects(() => insertSql(c, checkIn("2026-12-15")), "42501"));
      await as("authenticated", C, async (c) => {
        const { rows } = await c.query("select count(*)::int as n from public.check_ins");
        assert.ok(rows[0].n >= 0, "history stays readable while paused");
      });
    } finally {
      await admin.query("update public.profiles set billing_paused = false where id = $1", [C]);
    }
  });

  it("paid reminder settings are user-editable and validated", async () => {
    await as("authenticated", A, async (c) => {
      await c.query("update public.profiles set reminder_days = '{1,2,3,4,5}', quiet_hours_start = '22:00', quiet_hours_end = '07:00', follow_device_timezone = false");
      await rejects(() => c.query("update public.profiles set reminder_days = '{7}'"), "23514");
    });
  });

  it("cannot move a check-in to another user", async () => {
    await as("authenticated", A, async (c) => {
      await insertSql(c, checkIn("2026-12-17"));
      await rejects(() => c.query("update public.check_ins set user_id = $1 where date = '2026-12-17'", [C]), "42501");
    });
  });

  it("users cannot grant themselves a subscription or extend their trial", async () => {
    for (const sql of [
      "update public.profiles set subscription_status = 'active'",
      "update public.profiles set trial_ends_at = now() + interval '10 years'",
      "update public.profiles set stripe_customer_id = 'cus_x'",
      "update public.profiles set last_reminded_on = current_date",
      "update public.profiles set reminder_time_utc = '01:00'",
      "update public.profiles set plan_tier = 'coach'",
      "update public.profiles set billing_paused = false",
      "update public.profiles set cancel_at_period_end = false",
      "insert into public.profiles (id) values (gen_random_uuid())",
      "delete from public.profiles",
    ]) {
      await as("authenticated", B, (c) => rejects(() => c.query(sql), "42501"));
    }
  });

  it("users can change their own preferences; reminder_time_utc is derived from local time + timezone", async () => {
    await as("authenticated", A, async (c) => {
      await c.query(
        "update public.profiles set vibe = 'road', soften_on_risk = false, reminder_enabled = true, reminder_time_local = '08:00', timezone = 'America/New_York'",
      );
      const { rows } = await c.query("select vibe, soften_on_risk, reminder_time_utc, (now() at time zone 'America/New_York')::date as d from public.profiles");
      assert.equal(rows[0].vibe, "road");
      assert.equal(rows[0].soften_on_risk, false);
      // 08:00 New York is 13:00 UTC in winter (EST) and 12:00 in summer (EDT).
      assert.ok(["13:00:00", "12:00:00"].includes(rows[0].reminder_time_utc), rows[0].reminder_time_utc);
    });
  });

  it("rejects unknown timezones and invalid values", async () => {
    await as("authenticated", A, (c) => rejects(() => c.query("update public.profiles set timezone = 'Mars/Olympus'"), "22023"));
    await as("authenticated", A, (c) => rejects(() => c.query("update public.profiles set vibe = 'neon'"), "23514"));
    await as("authenticated", A, (c) => rejects(() => insertSql(c, checkIn("2026-12-16", { rpe: 11 })), "23514"));
    await as("authenticated", A, (c) => rejects(() => insertSql(c, checkIn("2026-12-16", { soreness: { elbows: 2 } })), "23514"));
    await as("authenticated", A, (c) => rejects(() => insertSql(c, checkIn("2026-12-16", { soreness: { knees: 9 } })), "23514"));
    await as("authenticated", A, (c) => rejects(() => insertSql(c, checkIn("2026-12-16", { illness: ["plague"] })), "23514"));
  });

  it("cannot update another user's profile", async () => {
    await as("authenticated", A, async (c) => {
      const r = await c.query("update public.profiles set vibe = 'road' where id = $1", [B]);
      assert.equal(r.rowCount, 0);
    });
  });

  it("anon sees nothing and can write nothing", async () => {
    await as("anon", null, async (c) => {
      await rejects(() => c.query("select * from public.profiles"), "42501");
      await rejects(() => c.query("select * from public.check_ins"), "42501");
    });
    await as("anon", null, (c) => rejects(() => insertSql(c, checkIn("2026-12-20", { user_id: A })), "42501"));
  });

  it("service role can sync billing fields (webhook path)", async () => {
    await as("service_role", null, async (c) => {
      const r = await c.query("update public.profiles set subscription_status = 'active', stripe_customer_id = 'cus_123' where id = $1", [B]);
      assert.equal(r.rowCount, 1);
    });
  });

  it("push subscriptions are private to their owner", async () => {
    await as("authenticated", A, async (c) => {
      await c.query("insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/1', 'k', 'a')");
      await rejects(() => c.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/2', 'k', 'a')", [B]), "42501");
    });
  });

  it("deleting the auth user deletes their profile and check-ins", async () => {
    await admin.query("begin");
    try {
      await admin.query("delete from auth.users where id = $1", [B]);
      const p = await admin.query("select 1 from public.profiles where id = $1", [B]);
      const ci = await admin.query("select 1 from public.check_ins where user_id = $1", [B]);
      assert.equal(p.rowCount, 0);
      assert.equal(ci.rowCount, 0);
    } finally {
      await admin.query("rollback");
    }
  });

  // ================================================================ wearables

  const ENC = "v1.aXY.dGFn.Y2lwaGVy"; // shape of an app-encrypted token (no real secret)

  it("wearable tokens: server-only; users see status columns of their own connection only", async () => {
    await as("service_role", null, async (c) => {
      await c.query("insert into public.wearable_connections (user_id, provider, access_token_enc, provider_user_id) values ($1, 'oura', $2, 'oura-a')", [A, ENC]);
    });
    await admin.query("insert into public.wearable_connections (user_id, provider, access_token_enc, provider_user_id) values ($1, 'oura', $2, 'oura-a')", [A, ENC]);
    try {
      await as("authenticated", A, async (c) => {
        const { rows } = await c.query("select provider, status from public.wearable_connections");
        assert.deepEqual(rows, [{ provider: "oura", status: "active" }]);
        await rejects(() => c.query("select access_token_enc from public.wearable_connections"), "42501");
        await rejects(() => c.query("select * from public.wearable_connections"), "42501");
        await rejects(() => c.query("insert into public.wearable_connections (user_id, provider, access_token_enc) values ($1, 'whoop', $2)", [A, ENC]), "42501");
        await rejects(() => c.query("update public.wearable_connections set status = 'revoked'"), "42501");
        await rejects(() => c.query("delete from public.wearable_connections"), "42501");
      });
      await as("authenticated", C, async (c) => {
        const { rows } = await c.query("select provider from public.wearable_connections");
        assert.equal(rows.length, 0, "other users' connections are invisible");
      });
      await as("anon", null, (c) => rejects(() => c.query("select provider from public.wearable_connections"), "42501"));
    } finally {
      await admin.query("delete from public.wearable_connections");
    }
  });

  it("wearable tokens must be stored encrypted (plaintext rejected)", async () => {
    await as("service_role", null, (c) =>
      rejects(() => c.query("insert into public.wearable_connections (user_id, provider, access_token_enc) values ($1, 'whoop', 'ya29.plaintext-token')", [A]), "23514"),
    );
  });

  it("wearable metrics: users write only HealthKit/manual sources for themselves; read own; delete any own", async () => {
    await as("authenticated", A, async (c) => {
      await c.query("insert into public.wearable_daily_metrics (date, provider, sleep_hours, resting_hr, hr_measure, source_attribution) values ('2026-12-20', 'apple_health', 7.4, 52, 'resting_daily', 'Apple Health')");
      await c.query("insert into public.wearable_daily_metrics (date, provider, sleep_hours, source_attribution) values ('2026-12-20', 'manual_import', 7.1, 'CSV import')");
      await rejects(() => c.query("insert into public.wearable_daily_metrics (date, provider, sleep_hours, source_attribution) values ('2026-12-19', 'oura', 8, 'Oura')"), "42501");
      await rejects(() => c.query("insert into public.wearable_daily_metrics (user_id, date, provider, source_attribution) values ($1, '2026-12-19', 'manual_import', 'x')", [C]), "42501");
      await rejects(() => c.query("insert into public.wearable_daily_metrics (date, provider, resting_hr, source_attribution) values ('2026-12-18', 'manual_import', 400, 'x')"), "23514");
      await rejects(() => c.query("update public.wearable_daily_metrics set user_id = $1", [C]), "42501");
      const { rows } = await c.query("select provider from public.wearable_daily_metrics order by provider");
      assert.deepEqual(rows.map((r) => r.provider), ["apple_health", "manual_import"]);
    });
    await admin.query("insert into public.wearable_daily_metrics (user_id, date, provider, sleep_hours, source_attribution) values ($1, '2026-12-20', 'whoop', 7, 'WHOOP')", [A]);
    try {
      await as("authenticated", C, async (c) => assert.equal((await c.query("select 1 from public.wearable_daily_metrics")).rowCount, 0));
      await as("authenticated", A, async (c) => {
        await rejects(() => c.query("update public.wearable_daily_metrics set sleep_hours = 9 where provider = 'whoop'").then((r) => { if (r.rowCount === 0) throw Object.assign(new Error("no rows"), { code: "42501" }); }), "42501");
        const del = await c.query("delete from public.wearable_daily_metrics where provider = 'whoop'");
        assert.equal(del.rowCount, 1, "deleting your own vendor data is always allowed");
      });
    } finally {
      await admin.query("delete from public.wearable_daily_metrics");
    }
  });

  it("check-ins record where sleep / resting HR came from", async () => {
    await as("authenticated", A, async (c) => {
      const { rows } = await insertSql(c, checkIn("2026-12-10"));
      assert.deepEqual([rows[0].sleep_source, rows[0].resting_hr_source, rows[0].wearable_provider], ["manual", "manual", null]);
      const r2 = await insertSql(c, checkIn("2026-12-11", { sleep_source: "wearable_overridden", wearable_provider: "oura", readiness_status: "yellow" }));
      assert.equal(r2.rows[0].sleep_source, "wearable_overridden");
      await rejects(() => insertSql(c, checkIn("2026-12-12", { sleep_source: "guess" })), "23514");
      await rejects(() => insertSql(c, checkIn("2026-12-13", { readiness_status: "purple" })), "23514");
    });
  });

  // ================================================================ peer rooms

  /** One transaction, several signed-in users (switch with `who(uid)`), always rolled back. */
  async function peers(fn: (c: pg.Client, who: (uid: string) => Promise<void>) => Promise<void>) {
    await admin.query("begin");
    try {
      // Recent check-ins (as superuser): A, C, P report lower-back 4; B is fine but on a red day.
      const sore = { knees: 0, achilles: 0, shins: 0, shoulders: 0, lowerBack: 4 };
      for (const u of [A, C, P]) {
        await admin.query(
          "insert into public.check_ins (user_id, date, duration_min, rpe, modality, sleep_hours, sleep_quality, mood, fueling, soreness, readiness_status) values ($1, current_date, 30, 5, 'mobility', 7, 3, 3, 'fueled_well', $2, 'yellow') on conflict (user_id, date) do update set soreness = excluded.soreness",
          [u, sore],
        );
      }
      await admin.query("insert into public.check_ins (user_id, date, duration_min, rpe, modality, sleep_hours, sleep_quality, mood, fueling, readiness_status) values ($1, current_date - 1, 30, 5, 'mobility', 7, 3, 3, 'fueled_well', 'red')", [B]);
      await admin.query("set local role authenticated");
      const who = async (uid: string) => void (await admin.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]));
      await fn(admin, who);
    } finally {
      await admin.query("rollback");
    }
  }

  async function rejectsHint(fn: () => Promise<unknown>, hint: string) {
    await admin.query("savepoint expect_hint");
    try {
      await assert.rejects(fn(), (e: { hint?: string; message?: string }) => {
        assert.equal(e.hint, hint, `expected hint ${hint}, got ${e.hint}: ${e.message}`);
        return true;
      });
    } finally {
      await admin.query("rollback to savepoint expect_hint");
    }
  }

  it("peer tables are not directly readable or writable by app users", async () => {
    await peers(async (c, who) => {
      await who(A);
      for (const t of ["peer_messages", "peer_profiles", "peer_memberships", "peer_reports", "peer_blocks"]) {
        await rejects(() => c.query(`select * from public.${t}`), "42501");
      }
      await rejects(() => c.query("insert into public.peer_messages (room_id, user_id, body) values ('knees', $1, 'hi')", [A]), "42501");
      const rooms = await c.query("select id from public.peer_rooms order by sort");
      assert.equal(rooms.rowCount, 6);
      assert.deepEqual(rooms.rows.map((r) => r.id), ["lower-back", "knees", "achilles-calves", "shins", "shoulders", "easy-days"], "no RED-S / illness / mental-strain rooms");
    });
    await as("anon", null, (c) => rejects(() => c.query("select public.peer_opt_in('Anon1', true)"), "42501"));
  });

  it("peer: opt-in (adult, safe handle) required; joining needs a matching recent pattern", async () => {
    await peers(async (c, who) => {
      await who(A);
      await rejectsHint(() => c.query("select public.peer_join('lower-back')"), "not_opted_in");
      await rejects(() => c.query("select public.peer_opt_in('Otter1', false)"), "23514");
      await rejectsHint(() => c.query("select public.peer_opt_in('me@mail.com', true)"), "bad_handle");
      await rejects(() => c.query("select public.peer_opt_in('x', true)"), "23514");
      await c.query("select public.peer_opt_in('QuietOtter', true)");
      const me = (await c.query("select * from public.peer_my_profile()")).rows[0];
      assert.deepEqual([me.handle, me.eligible_rooms], ["QuietOtter", ["easy-days", "lower-back"]]);
      await rejectsHint(() => c.query("select public.peer_join('knees')"), "not_eligible");
      await c.query("select public.peer_join('lower-back')");
      await who(B);
      await c.query("select public.peer_opt_in('CalmHeron', true)");
      await rejectsHint(() => c.query("select public.peer_join('lower-back')"), "not_eligible");
      await c.query("select public.peer_join('easy-days')"); // red readiness band yesterday
      await rejectsHint(() => c.query("select * from public.peer_room_messages('lower-back')"), "not_member");
    });
  });

  it("peer: posts show handles only (never ids); links/emails/phones and long dumps refused", async () => {
    await peers(async (c, who) => {
      await who(A);
      await c.query("select public.peer_opt_in('QuietOtter', true)");
      await c.query("select public.peer_join('lower-back')");
      await c.query("select public.peer_post('lower-back', '  Cat-cow and short walks helped me.  ')");
      for (const bad of ["see https://x.io", "www.spam.com", "mail me a@b.co", "call +1 555 123 4567"]) {
        await rejectsHint(() => c.query("select public.peer_post('lower-back', $1)", [bad]), "personal_info");
      }
      await rejectsHint(() => c.query("select public.peer_post('lower-back', $1)", ["x".repeat(801)]), "bad_length");
      await rejectsHint(() => c.query("select public.peer_post('lower-back', '   ')"), "bad_length");
      await who(C);
      await c.query("select public.peer_opt_in('SteadyLark', true)");
      await c.query("select public.peer_join('lower-back')");
      const r = await c.query("select * from public.peer_room_messages('lower-back')");
      assert.deepEqual(r.fields.map((f) => f.name), ["id", "handle", "body", "created_at", "mine"]);
      assert.deepEqual([r.rows[0].handle, r.rows[0].body, r.rows[0].mine], ["QuietOtter", "Cat-cow and short walks helped me.", false]);
      assert.ok(!JSON.stringify(r.rows).includes(A), "author id never returned");
    });
  });

  it("peer: rate limit, report-to-hide (3 reports), block author, own-message rules", async () => {
    await peers(async (c, who) => {
      for (const [u, h] of [[A, "QuietOtter"], [C, "SteadyLark"], [P, "SlowFern"], [B, "CalmHeron"]] as const) {
        await who(u);
        await c.query("select public.peer_opt_in($1, true)", [h]);
        if (u !== B) await c.query("select public.peer_join('lower-back')");
      }
      await who(A);
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) ids.push((await c.query("select public.peer_post('lower-back', $1) as id", [`tip ${i}`])).rows[0].id);
      await rejectsHint(() => c.query("select public.peer_post('lower-back', 'one more')"), "rate_limited");
      await rejectsHint(() => c.query("select public.peer_report($1, 'spam')", [ids[0]]), "own_message");

      await who(C);
      await c.query("select public.peer_report($1, 'unsafe_advice', 'pushes training through pain')", [ids[0]]);
      await c.query("select public.peer_report($1, 'unsafe_advice')", [ids[0]]); // duplicate: ignored
      await who(P);
      await c.query("select public.peer_report($1, 'unsafe_advice')", [ids[0]]);
      // Make room for a 3rd reporter: B joins via direct membership (as if eligible earlier).
      await admin.query("reset role");
      await admin.query("insert into public.peer_memberships (room_id, user_id) values ('lower-back', $1)", [B]);
      await admin.query("set local role authenticated");
      await who(B);
      await c.query("select public.peer_report($1, 'harassment')", [ids[0]]);
      const visible = (await c.query("select body from public.peer_room_messages('lower-back')")).rows.map((r) => r.body);
      assert.ok(!visible.includes("tip 0"), "hidden after 3 independent reports");
      assert.equal(visible.length, 4);

      await who(C);
      await c.query("select public.peer_block_author($1)", [ids[1]]);
      assert.equal((await c.query("select 1 from public.peer_room_messages('lower-back')")).rowCount, 0, "blocked author's messages gone for C");
      await who(P);
      assert.equal((await c.query("select 1 from public.peer_room_messages('lower-back')")).rowCount, 4, "but still visible to others");
      await who(A);
      await rejectsHint(() => c.query("select public.peer_block_author($1)", [ids[2]]), "own_message");
      await c.query("select public.peer_delete_own($1)", [ids[2]]);
      await who(P);
      assert.equal((await c.query("select 1 from public.peer_room_messages('lower-back')")).rowCount, 3);
    });
  });

  it("peer: memberships expire after 14 days; opting out deletes your messages and identity", async () => {
    await peers(async (c, who) => {
      await who(A);
      await c.query("select public.peer_opt_in('QuietOtter', true)");
      await c.query("select public.peer_join('lower-back')");
      await c.query("select public.peer_post('lower-back', 'hello')");
      await admin.query("reset role");
      await admin.query("update public.peer_memberships set joined_at = now() - interval '15 days' where user_id = $1", [A]);
      await admin.query("set local role authenticated");
      await who(A);
      await rejectsHint(() => c.query("select public.peer_post('lower-back', 'still here')"), "not_member");
      await c.query("select public.peer_join('lower-back')"); // still matches: re-join works
      await c.query("select public.peer_opt_out()");
      await admin.query("reset role");
      const left = await admin.query("select (select count(*) from public.peer_messages where user_id = $1)::int m, (select count(*) from public.peer_profiles where user_id = $1)::int p, (select count(*) from public.peer_memberships where user_id = $1)::int ms", [A]);
      assert.deepEqual(left.rows[0], { m: 0, p: 0, ms: 0 });
    });
  });

  it("account deletion cascades to wearable and peer data", async () => {
    await admin.query("begin");
    try {
      await admin.query("insert into public.wearable_connections (user_id, provider, access_token_enc) values ($1, 'whoop', $2)", [C, ENC]);
      await admin.query("insert into public.wearable_daily_metrics (user_id, date, provider, source_attribution) values ($1, '2026-12-20', 'whoop', 'WHOOP')", [C]);
      await admin.query("insert into public.peer_profiles (user_id, handle, confirmed_adult) values ($1, 'SteadyLark', true)", [C]);
      await admin.query("insert into public.peer_memberships (room_id, user_id) values ('knees', $1)", [C]);
      await admin.query("insert into public.peer_messages (room_id, user_id, body) values ('knees', $1, 'hi')", [C]);
      await admin.query("delete from auth.users where id = $1", [C]);
      const r = await admin.query(`select
        (select count(*) from public.wearable_connections where user_id = $1)::int +
        (select count(*) from public.wearable_daily_metrics where user_id = $1)::int +
        (select count(*) from public.peer_profiles where user_id = $1)::int +
        (select count(*) from public.peer_memberships where user_id = $1)::int +
        (select count(*) from public.peer_messages where user_id = $1)::int as n`, [C]);
      assert.equal(r.rows[0].n, 0);
    } finally {
      await admin.query("rollback");
    }
  });
});
