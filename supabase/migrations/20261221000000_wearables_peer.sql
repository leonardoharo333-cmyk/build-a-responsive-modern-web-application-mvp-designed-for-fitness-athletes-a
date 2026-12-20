-- Steady: wearable sync foundations + opt-in peer recovery rooms.
-- Depends on 20261220000000_init.sql. Every new table has RLS on; anon gets nothing.

-- ================================================================ check_ins additions

-- Where sleep / resting HR came from, so a prefilled wearable value the user edited is
-- recorded as an override (the user's number always wins).
alter table public.check_ins
  add column sleep_source text not null default 'manual'
    check (sleep_source in ('manual', 'wearable', 'wearable_overridden')),
  add column resting_hr_source text not null default 'manual'
    check (resting_hr_source in ('manual', 'wearable', 'wearable_overridden')),
  add column wearable_provider text
    check (wearable_provider in ('oura', 'whoop', 'apple_health', 'manual_import')),
  -- Readiness band computed by the app's engine at save time. Used ONLY to match peer rooms;
  -- never read back as a source of truth for readiness.
  add column readiness_status text
    check (readiness_status in ('green', 'yellow', 'red'));

-- ================================================================ wearable_connections

-- OAuth connections (Oura, WHOOP). Tokens are AES-256-GCM encrypted by the app server
-- (WEARABLE_TOKEN_KEY) before they reach the database. Clients can see connection status,
-- never token columns; all writes go through server routes using the service role.
create table public.wearable_connections (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  provider          text not null check (provider in ('oura', 'whoop')),
  status            text not null default 'active'
                    check (status in ('active', 'needs_reauth', 'revoked', 'error')),
  provider_user_id  text,
  scopes            text[] not null default '{}',
  access_token_enc  text not null,
  refresh_token_enc text,
  token_key_version smallint not null default 1,
  token_expires_at  timestamptz,
  connected_at      timestamptz not null default now(),
  last_synced_at    timestamptz,
  last_error        text check (char_length(last_error) <= 300),
  constraint wearable_connections_one_per_provider unique (user_id, provider),
  constraint wearable_connections_provider_user unique (provider, provider_user_id),
  -- encrypted blobs look like v1.<iv>.<tag>.<ciphertext> (base64url); never plaintext tokens
  constraint wearable_tokens_encrypted check (
    access_token_enc ~ '^v[0-9]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
    and (refresh_token_enc is null or refresh_token_enc ~ '^v[0-9]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$')
  )
);

alter table public.wearable_connections enable row level security;
revoke all on public.wearable_connections from anon, authenticated;
grant select (id, user_id, provider, status, scopes, connected_at, last_synced_at, last_error)
  on public.wearable_connections to authenticated;

create policy "wearable_connections: read own status"
  on public.wearable_connections for select to authenticated
  using (user_id = auth.uid());

-- ================================================================ wearable_daily_metrics

-- One row per user, day and source. Vendor scores (sleep_score) are stored with their source
-- for display only. Steady never averages or mixes scores across vendors, and the readiness
-- engine never reads them: prefill uses sleep duration and resting HR as deltas from the
-- user's own per-source baseline.
create table public.wearable_daily_metrics (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date               date not null,
  provider           text not null check (provider in ('oura', 'whoop', 'apple_health', 'manual_import')),
  sleep_hours        numeric(4, 2) check (sleep_hours between 0 and 24),
  sleep_score        smallint check (sleep_score between 0 and 100),
  resting_hr         smallint check (resting_hr between 25 and 220),
  hr_measure         text check (hr_measure in ('lowest_sleep', 'average_sleep', 'morning_spot', 'resting_daily')),
  hrv_rmssd_ms       numeric(5, 1) check (hrv_rmssd_ms between 1 and 300),
  sync_status        text not null default 'synced' check (sync_status in ('synced', 'partial', 'pending', 'error')),
  source_attribution text not null check (char_length(source_attribution) between 1 and 120),
  synced_at          timestamptz not null default now(),
  constraint wearable_metrics_one_per_source unique (user_id, date, provider)
);

create index wearable_metrics_user_date on public.wearable_daily_metrics (user_id, date desc);

alter table public.wearable_daily_metrics enable row level security;
revoke all on public.wearable_daily_metrics from anon;

create policy "wearable_metrics: read own"
  on public.wearable_daily_metrics for select to authenticated
  using (user_id = auth.uid());

-- Clients may only write sources they produce themselves: the iOS HealthKit bridge and
-- manual CSV/JSON imports. Oura/WHOOP rows are written by the server (service role).
create policy "wearable_metrics: insert own client sources"
  on public.wearable_daily_metrics for insert to authenticated
  with check (user_id = auth.uid() and provider in ('apple_health', 'manual_import'));

create policy "wearable_metrics: update own client sources"
  on public.wearable_daily_metrics for update to authenticated
  using (user_id = auth.uid() and provider in ('apple_health', 'manual_import'))
  with check (user_id = auth.uid() and provider in ('apple_health', 'manual_import'));

-- Deleting your own data never requires anything.
create policy "wearable_metrics: delete own"
  on public.wearable_daily_metrics for delete to authenticated
  using (user_id = auth.uid());

-- ================================================================ peer recovery rooms

-- Rooms are fixed and match a *current* pattern in the member's own recent check-ins.
-- Deliberately no rooms for under-fueling / RED-S, illness or mental strain: peer advice
-- there can do real harm, so those flags route to Support and professionals instead.
create table public.peer_rooms (
  id          text primary key,
  title       text not null,
  description text not null,
  sort        smallint not null default 0
);

insert into public.peer_rooms (id, title, description, sort) values
  ('lower-back', 'Lower back', 'For people logging lower-back soreness of 3+ recently.', 1),
  ('knees', 'Knees', 'For people logging knee soreness of 3+ recently.', 2),
  ('achilles-calves', 'Achilles & calves', 'For people logging Achilles / calf soreness of 3+ recently.', 3),
  ('shins', 'Shins', 'For people logging shin soreness of 3+ recently.', 4),
  ('shoulders', 'Shoulders', 'For people logging shoulder soreness of 3+ recently.', 5),
  ('easy-days', 'Easy days', 'For people on a Yellow or Red readiness stretch: how you make easier days work.', 6);

-- Opt-in identity: a pseudonymous handle. Nothing else about the user is ever shown.
create table public.peer_profiles (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  handle                 text not null unique
                         check (handle ~ '^[A-Za-z][A-Za-z0-9_-]{2,23}$'),
  confirmed_adult        boolean not null check (confirmed_adult),
  guidelines_accepted_at timestamptz not null default now(),
  created_at             timestamptz not null default now()
);

create table public.peer_memberships (
  room_id   text not null references public.peer_rooms (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.peer_messages (
  id            uuid primary key default gen_random_uuid(),
  room_id       text not null references public.peer_rooms (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 800),
  created_at    timestamptz not null default now(),
  hidden        boolean not null default false,
  hidden_reason text check (hidden_reason in ('reports', 'moderator', 'author'))
);

create index peer_messages_room_time on public.peer_messages (room_id, created_at desc);
create index peer_messages_user_time on public.peer_messages (user_id, created_at desc);

create table public.peer_reports (
  message_id  uuid not null references public.peer_messages (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('unsafe_advice', 'harassment', 'spam', 'personal_info', 'crisis', 'other')),
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  primary key (message_id, reporter_id)
);

create table public.peer_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- No direct table access for app users: everything goes through the functions below,
-- which never return other users' ids. The service role (moderation) bypasses RLS.
alter table public.peer_rooms enable row level security;
alter table public.peer_profiles enable row level security;
alter table public.peer_memberships enable row level security;
alter table public.peer_messages enable row level security;
alter table public.peer_reports enable row level security;
alter table public.peer_blocks enable row level security;
revoke all on public.peer_rooms, public.peer_profiles, public.peer_memberships,
  public.peer_messages, public.peer_reports, public.peer_blocks from anon, authenticated;

create policy "peer_rooms: anyone signed in can list"
  on public.peer_rooms for select to authenticated using (true);
grant select on public.peer_rooms to authenticated;

-- ---------------------------------------------------------------- helpers

/** Rooms the caller qualifies for right now, from their own latest check-in in the last 3 days. */
create or replace function public.peer_eligible_rooms()
returns setof text
language sql stable security definer set search_path = public
as $$
  with latest as (
    select soreness, readiness_status
    from public.check_ins
    where user_id = auth.uid() and date >= current_date - 3
    order by date desc
    limit 1
  )
  select r.id from public.peer_rooms r, latest l
  where (r.id = 'lower-back' and (l.soreness ->> 'lowerBack')::int >= 3)
     or (r.id = 'knees' and (l.soreness ->> 'knees')::int >= 3)
     or (r.id = 'achilles-calves' and (l.soreness ->> 'achilles')::int >= 3)
     or (r.id = 'shins' and (l.soreness ->> 'shins')::int >= 3)
     or (r.id = 'shoulders' and (l.soreness ->> 'shoulders')::int >= 3)
     or (r.id = 'easy-days' and l.readiness_status in ('yellow', 'red'))
$$;

create or replace function public.peer_require_profile()
returns void language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not exists (select 1 from public.peer_profiles where user_id = auth.uid()) then
    raise exception 'opt in first' using errcode = 'P0001', hint = 'not_opted_in';
  end if;
end $$;

/** Memberships last 14 days; re-join (if the pattern still matches) to keep posting. */
create or replace function public.peer_is_member(p_room text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.peer_memberships
                 where room_id = p_room and user_id = auth.uid() and joined_at > now() - interval '14 days')
$$;

-- ---------------------------------------------------------------- profile / opt-in

create or replace function public.peer_opt_in(p_handle text, p_confirmed_adult boolean)
returns text language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if p_handle ~* '@|https?:|www\.' then
    raise exception 'handle must not contain contact details' using errcode = '22023', hint = 'bad_handle';
  end if;
  insert into public.peer_profiles (user_id, handle, confirmed_adult)
  values (auth.uid(), p_handle, coalesce(p_confirmed_adult, false))
  on conflict (user_id) do update set handle = excluded.handle;
  return p_handle;
end $$;

create or replace function public.peer_my_profile()
returns table (handle text, joined_rooms text[], eligible_rooms text[])
language sql stable security definer set search_path = public
as $$
  select p.handle,
         coalesce((select array_agg(room_id order by room_id) from public.peer_memberships
                   where user_id = auth.uid() and joined_at > now() - interval '14 days'), '{}'),
         coalesce((select array_agg(e order by e) from public.peer_eligible_rooms() e), '{}')
  from (select auth.uid() as uid) u
  left join public.peer_profiles p on p.user_id = u.uid
$$;

/** Leave everything and delete your peer identity AND your messages. */
create or replace function public.peer_opt_out()
returns void language plpgsql security definer set search_path = public
as $$
begin
  delete from public.peer_messages where user_id = auth.uid();
  delete from public.peer_memberships where user_id = auth.uid();
  delete from public.peer_blocks where blocker_id = auth.uid();
  delete from public.peer_profiles where user_id = auth.uid();
end $$;

-- ---------------------------------------------------------------- rooms

create or replace function public.peer_join(p_room text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  perform public.peer_require_profile();
  if not exists (select 1 from public.peer_eligible_rooms() e where e = p_room) then
    raise exception 'your recent check-ins do not match this room' using errcode = 'P0001', hint = 'not_eligible';
  end if;
  insert into public.peer_memberships (room_id, user_id) values (p_room, auth.uid())
  on conflict (room_id, user_id) do update set joined_at = now();
end $$;

create or replace function public.peer_leave(p_room text)
returns void language sql security definer set search_path = public
as $$ delete from public.peer_memberships where room_id = p_room and user_id = auth.uid() $$;

create or replace function public.peer_post(p_room text, p_body text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  b text := btrim(coalesce(p_body, ''));
  new_id uuid;
begin
  perform public.peer_require_profile();
  if not public.peer_is_member(p_room) then
    raise exception 'join this room first' using errcode = 'P0001', hint = 'not_member';
  end if;
  if char_length(b) = 0 or char_length(b) > 800 then
    raise exception 'messages are 1 to 800 characters' using errcode = '22023', hint = 'bad_length';
  end if;
  -- Privacy & spam: no links, emails or phone numbers in a room of strangers.
  if b ~* '(https?://|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\+?[0-9][0-9 ().-]{7,}[0-9])' then
    raise exception 'no links, emails or phone numbers' using errcode = '22023', hint = 'personal_info';
  end if;
  if (select count(*) from public.peer_messages where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 5
     or (select count(*) from public.peer_messages where user_id = auth.uid() and created_at > now() - interval '1 day') >= 60 then
    raise exception 'slow down a little' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  insert into public.peer_messages (room_id, user_id, body) values (p_room, auth.uid(), b) returning id into new_id;
  return new_id;
end $$;

/** Messages visible to the caller. Never returns author ids. */
create or replace function public.peer_room_messages(p_room text, p_before timestamptz default null, p_limit int default 50)
returns table (id uuid, handle text, body text, created_at timestamptz, mine boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public.peer_require_profile();
  if not public.peer_is_member(p_room) then
    raise exception 'join this room first' using errcode = 'P0001', hint = 'not_member';
  end if;
  return query
    select m.id, coalesce(p.handle, 'former member'), m.body, m.created_at, m.user_id = auth.uid()
    from public.peer_messages m
    left join public.peer_profiles p on p.user_id = m.user_id
    where m.room_id = p_room
      and not m.hidden
      and (p_before is null or m.created_at < p_before)
      and not exists (select 1 from public.peer_blocks b where b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
    order by m.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 100);
end $$;

create or replace function public.peer_delete_own(p_message uuid)
returns void language sql security definer set search_path = public
as $$ delete from public.peer_messages where id = p_message and user_id = auth.uid() $$;

-- ---------------------------------------------------------------- report / block

create or replace function public.peer_report(p_message uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = public
as $$
declare
  msg record;
begin
  perform public.peer_require_profile();
  select room_id, user_id into msg from public.peer_messages where id = p_message;
  if not found or not public.peer_is_member(msg.room_id) then
    raise exception 'message not found' using errcode = 'P0001', hint = 'not_found';
  end if;
  if msg.user_id = auth.uid() then
    raise exception 'you cannot report your own message' using errcode = 'P0001', hint = 'own_message';
  end if;
  insert into public.peer_reports (message_id, reporter_id, reason, note)
  values (p_message, auth.uid(), p_reason, nullif(btrim(p_note), ''))
  on conflict (message_id, reporter_id) do nothing;
  -- Three independent reports hide a message until a moderator reviews it.
  update public.peer_messages set hidden = true, hidden_reason = 'reports'
  where id = p_message and not hidden
    and (select count(*) from public.peer_reports where message_id = p_message) >= 3;
end $$;

/** Block the author of a message (their messages disappear for you). The author's id is never revealed. */
create or replace function public.peer_block_author(p_message uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  author uuid;
begin
  perform public.peer_require_profile();
  select user_id into author from public.peer_messages where id = p_message;
  if author is null then raise exception 'message not found' using errcode = 'P0001', hint = 'not_found'; end if;
  if author = auth.uid() then raise exception 'you cannot block yourself' using errcode = 'P0001', hint = 'own_message'; end if;
  insert into public.peer_blocks (blocker_id, blocked_id) values (auth.uid(), author) on conflict do nothing;
end $$;

create or replace function public.peer_clear_blocks()
returns void language sql security definer set search_path = public
as $$ delete from public.peer_blocks where blocker_id = auth.uid() $$;

-- Supabase grants EXECUTE on new functions to anon by default: take that back everywhere.
do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'peer\_%'
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
