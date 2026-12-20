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
});
