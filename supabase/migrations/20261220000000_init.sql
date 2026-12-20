-- Steady: profiles + check-ins with Row Level Security.
--
-- Security model
--   * Every table has RLS on. `anon` gets nothing.
--   * Users can read and delete their own rows at any time (their data is theirs).
--   * Writing check-ins requires an active subscription or trial, enforced HERE by
--     public.has_active_access(), not just in the UI.
--   * Users can update only their preference columns on `profiles`. Billing columns
--     (subscription_status, stripe_*, trial_ends_at, …) are writable only by the
--     service role (Stripe webhook / cron), via column-level privileges.

-- ---------------------------------------------------------------- profiles

create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  email                  text,

  -- preferences (user-editable)
  vibe                   text not null default 'iron' check (vibe in ('editorial', 'iron', 'road')),
  soften_on_risk         boolean not null default true,
  rest_day_permission    boolean not null default false,
  reminder_enabled       boolean not null default false,
  -- The reminder time is stored as LOCAL wall-clock time + IANA timezone, so it stays
  -- correct across daylight-saving changes. reminder_time_utc is derived from them on
  -- every write (trigger below) and reflects today's UTC offset.
  reminder_time_local    time not null default '08:00',
  timezone               text not null default 'UTC',
  reminder_time_utc      time,
  reminder_channel       text not null default 'email' check (reminder_channel in ('email', 'push')),
  -- Paid scheduling options. Weekdays use 0 = Sunday … 6 = Saturday in the user's timezone.
  reminder_days          smallint[] not null default '{0,1,2,3,4,5,6}'
                         check (reminder_days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  quiet_hours_start      time,
  quiet_hours_end        time,
  -- When true the app updates `timezone` from the device, so reminders follow you when travelling.
  follow_device_timezone boolean not null default true,

  -- billing (service role only)
  -- 'plus' = solo paid plan. 'coach' = roster add-on (entitlement-ready; no roster features yet).
  plan_tier              text check (plan_tier in ('plus', 'coach')),
  subscription_status    text check (subscription_status in (
                           'trialing', 'active', 'past_due', 'canceled', 'unpaid',
                           'incomplete', 'incomplete_expired', 'paused')),
  stripe_customer_id     text unique,
  stripe_subscription_id text,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  -- Off-season pause (Stripe pause_collection). While paused the account uses the free tier.
  billing_paused         boolean not null default false,
  pause_resumes_at       timestamptz,
  trial_ends_at          timestamptz not null default (now() + interval '14 days'),

  -- reminder bookkeeping (service role only)
  last_reminded_on       date,

  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on column public.profiles.trial_ends_at is 'App-level free trial (no card). Stripe subscription status is tracked separately.';

-- Keep updated_at and reminder_time_utc current; reject unknown timezones.
create or replace function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  new.reminder_time_utc :=
    ((current_date + new.reminder_time_local) at time zone new.timezone at time zone 'UTC')::time;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

-- Create a profile for every new auth user; keep email in sync.
create or replace function public.handle_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (id, email) values (new.id, new.email)
    on conflict (id) do nothing;
  elsif new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_auth_user();

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_auth_user();

-- Single definition of "may write synced data" (the paid / trial tier). Mirrored in
-- lib/entitlement.ts. The free safety core never depends on this: it runs on the device.
create or replace function public.has_active_access(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid
      and ((p.subscription_status in ('active', 'trialing', 'past_due') and not p.billing_paused)
           or p.trial_ends_at > now())
  );
$$;

revoke all on function public.has_active_access(uuid) from public, anon;
grant execute on function public.has_active_access(uuid) to authenticated, service_role;

alter table public.profiles enable row level security;

create policy "profiles: read own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level lockdown: authenticated users may only change preference columns.
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke select on public.profiles from anon;
grant update (vibe, soften_on_risk, rest_day_permission, reminder_enabled,
              reminder_time_local, timezone, reminder_channel, reminder_days,
              quiet_hours_start, quiet_hours_end, follow_device_timezone)
  on public.profiles to authenticated;

-- ---------------------------------------------------------------- check_ins

-- Soreness must be an object of the five known joints, each a number 0–5.
create or replace function public.valid_soreness(s jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(s) = 'object'
     and coalesce((
       select bool_and(
                k in ('knees', 'achilles', 'shins', 'shoulders', 'lowerBack')
                and jsonb_typeof(v) = 'number'
                and (v #>> '{}')::numeric between 0 and 5)
       from pg_catalog.jsonb_each(s) as e(k, v)
     ), true);
$$;

create table public.check_ins (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date            date not null,
  duration_min    integer not null check (duration_min between 0 and 600),
  rpe             integer not null check (rpe between 1 and 10),
  modality        text not null check (modality in ('strength', 'cardio_plyo', 'mobility', 'rest')),
  sleep_hours     numeric(4, 2) not null check (sleep_hours between 0 and 24),
  sleep_quality   integer not null check (sleep_quality between 1 and 5),
  resting_hr      integer check (resting_hr between 25 and 220),
  mood            integer not null check (mood between 1 and 5),
  soreness        jsonb not null default '{"knees":0,"achilles":0,"shins":0,"shoulders":0,"lowerBack":0}',
  fueling         text not null check (fueling in ('fueled_well', 'slightly_under', 'running_on_empty')),
  rest_day_guilt  boolean not null default false,
  illness         text[] not null default '{}'
                  check (illness <@ array['sore_throat', 'congestion', 'chills', 'unusual_fatigue']::text[]),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint check_ins_one_per_day unique (user_id, date),
  constraint soreness_shape check (public.valid_soreness(soreness))
);

create index check_ins_user_date on public.check_ins (user_id, date desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;

create trigger check_ins_touch before update on public.check_ins
  for each row execute function public.touch_updated_at();

alter table public.check_ins enable row level security;

create policy "check_ins: read own"
  on public.check_ins for select to authenticated
  using (user_id = (select auth.uid()));

create policy "check_ins: insert own with access"
  on public.check_ins for insert to authenticated
  with check (user_id = (select auth.uid()) and public.has_active_access());

create policy "check_ins: update own with access"
  on public.check_ins for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.has_active_access());

-- Deleting your own data never requires a subscription.
create policy "check_ins: delete own"
  on public.check_ins for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.check_ins from anon;

-- ---------------------------------------------------------------- push (scaffold)

-- Web-push subscriptions. Not used for sending yet; see lib/reminders/channels.ts.
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "push: manage own"
  on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon;
