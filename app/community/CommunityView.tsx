"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Ban, Flag, MessageCircle, Send, Trash2, Users } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { CrisisBanner } from "@/components/peer/CrisisBanner";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { isPeerRoomsEnabled } from "@/lib/env";
import { useStore } from "@/lib/storage";
import { GUIDELINES, HANDLE_RE, looksLikePersonalInfo, MAX_MESSAGE, peerError, REPORT_REASONS, suggestHandle } from "@/lib/peer/client";
import type { PeerMessage } from "@/lib/supabase/database.types";

const btn = "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
const primary = "inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-60";

interface Room {
  id: string;
  title: string;
  description: string;
}
interface Me {
  handle: string | null;
  joined_rooms: string[];
  eligible_rooms: string[];
}

export function CommunityView() {
  const { auth } = useStore();
  const sb = getBrowserSupabase();
  const [me, setMe] = useState<Me | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [room, setRoom] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    const [p, r] = await Promise.all([sb.rpc("peer_my_profile"), sb.from("peer_rooms").select("id, title, description").order("sort")]);
    if (p.error) return setErr(peerError(p.error));
    setMe(p.data?.[0] ?? { handle: null, joined_rooms: [], eligible_rooms: [] });
    setRooms(r.data ?? []);
  }, [sb]);

  useEffect(() => {
    if (auth === "signed-in") void load();
    const q = new URLSearchParams(window.location.search).get("room");
    if (q) setRoom(q);
  }, [auth, load]);

  if (!isPeerRoomsEnabled || !sb) {
    return (
      <Card className="mx-auto max-w-xl">
        <h1 className="font-display text-2xl tracking-tight">Peer rooms aren&apos;t open yet</h1>
        <p className="mt-2 text-sm text-muted">
          Small, moderated rooms for people logging similar patterns are in development. They open only once there are people moderating them.
        </p>
      </Card>
    );
  }
  if (auth === "loading") return <div className="mx-auto h-72 max-w-2xl animate-pulse rounded-card bg-surface" aria-busy="true" aria-label="Loading" />;
  if (auth !== "signed-in") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="font-display text-2xl tracking-tight">Sign in to join peer rooms</h1>
        <p className="mt-2 text-sm text-muted">Rooms are opt-in and anonymous. Your email and check-ins are never shown to anyone.</p>
        <Link href="/login?next=/community" className="mt-4 inline-block rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent">
          Sign in
        </Link>
      </Card>
    );
  }
  if (!me) return <div className="mx-auto h-72 max-w-2xl animate-pulse rounded-card bg-surface" aria-busy="true" aria-label="Loading" />;

  const go = (id: string | null) => {
    setRoom(id);
    window.history.replaceState(null, "", id ? `/community?room=${id}` : "/community");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4" data-testid="community">
      <h1 className="font-display text-3xl tracking-tight">Peer rooms</h1>
      {err && (
        <p role="status" className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
          {err}
        </p>
      )}
      {!me.handle ? (
        <OptIn onDone={load} />
      ) : room && me.joined_rooms.includes(room) ? (
        <Thread room={rooms.find((r) => r.id === room) ?? { id: room, title: room, description: "" }} handle={me.handle} onBack={() => go(null)} onLeft={async () => (go(null), await load())} />
      ) : (
        <RoomList me={me} rooms={rooms} onOpen={go} onChanged={load} setErr={setErr} />
      )}
    </div>
  );
}

function OptIn({ onDone }: { onDone: () => Promise<void> }) {
  const [handle, setHandle] = useState("");
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setHandle(suggestHandle()), []);
  const valid = HANDLE_RE.test(handle) && !/@|https?:|www\./i.test(handle);
  return (
    <Card>
      <CardHeader title="Join anonymously" subtitle="Opt-in. You can leave and delete everything you posted at any time." icon={<Users className="h-5 w-5" />} />
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-muted">
        {GUIDELINES.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ul>
      <p className="mb-4 text-sm text-muted">
        Rooms are matched to what you&apos;ve logged recently (for example lower-back soreness of 3+, or a Yellow/Red stretch). Other people see only your
        handle and what you write: never your email, check-ins, notes or scores.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          const { error } = await getBrowserSupabase()!.rpc("peer_opt_in", { p_handle: handle, p_confirmed_adult: adult });
          setBusy(false);
          if (error) return setErr(peerError(error));
          await onDone();
        }}
        className="space-y-3"
      >
        <label className="block text-sm font-medium" htmlFor="handle">
          Handle
        </label>
        <div className="flex gap-2">
          <input id="handle" value={handle} onChange={(e) => setHandle(e.target.value.trim())} maxLength={24} className="w-56 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm" />
          <button type="button" className={btn} onClick={() => setHandle(suggestHandle())}>
            Suggest another
          </button>
        </div>
        <p className="text-xs text-faint">Don&apos;t use your real name or a handle you use elsewhere.</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1" /> I&apos;m 18 or older.
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" /> I&apos;ll follow the guidelines above, and
          I understand peers aren&apos;t medical advice.
        </label>
        {err && (
          <p role="alert" className="text-sm text-coral">
            {err}
          </p>
        )}
        <button className={primary} disabled={busy || !valid || !adult || !agree}>
          Join peer rooms
        </button>
      </form>
    </Card>
  );
}

function RoomList({ me, rooms, onOpen, onChanged, setErr }: { me: Me; rooms: Room[]; onOpen: (id: string) => void; onChanged: () => Promise<void>; setErr: (s: string | null) => void }) {
  const sb = getBrowserSupabase()!;
  const [busy, setBusy] = useState(false);
  const visible = rooms.filter((r) => me.joined_rooms.includes(r.id) || me.eligible_rooms.includes(r.id));
  return (
    <>
      <CrisisBanner />
      <Card>
        <CardHeader title={`You're ${me.handle}`} subtitle="Rooms that match your synced check-ins from the last 3 days. Membership lasts 14 days." icon={<MessageCircle className="h-5 w-5" />} />
        {visible.length === 0 ? (
          <p className="text-sm text-muted" data-testid="no-rooms">
            No rooms match right now. Rooms open up when your synced check-ins show something specific, like a sore area at 3/5 or higher or a Yellow/Red
            stretch. That&apos;s a good thing.
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map((r) => {
              const joined = me.joined_rooms.includes(r.id);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5" data-testid={`room-${r.id}`}>
                  <div>
                    <p className="text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-faint">{r.description}</p>
                  </div>
                  {joined ? (
                    <button className={primary} onClick={() => onOpen(r.id)}>
                      Open
                    </button>
                  ) : (
                    <button
                      className={btn}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        const { error } = await sb.rpc("peer_join", { p_room: r.id });
                        setBusy(false);
                        setErr(error ? peerError(error) : null);
                        if (!error) (await onChanged(), onOpen(r.id));
                      }}
                    >
                      Join
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-xs text-faint">
          There are no rooms for illness, under-fueling or mental strain on purpose. Those deserve real support, so Steady points you to Support and to
          professionals instead.
        </p>
      </Card>
      <Card>
        <div className="flex flex-wrap gap-2">
          <button
            className={btn}
            disabled={busy}
            onClick={async () => {
              await sb.rpc("peer_clear_blocks");
              setErr("Unblocked everyone you'd blocked.");
            }}
          >
            Unblock everyone
          </button>
          <button
            className={btn}
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Leave peer rooms and delete every message you've posted? This can't be undone.")) return;
              const { error } = await sb.rpc("peer_opt_out");
              setErr(error ? peerError(error) : "You've left peer rooms. Your handle and messages are deleted.");
              await onChanged();
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Leave and delete my messages
          </button>
        </div>
      </Card>
    </>
  );
}

function Thread({ room, handle, onBack, onLeft }: { room: Room; handle: string; onBack: () => void; onLeft: () => Promise<void> }) {
  const sb = getBrowserSupabase()!;
  const [msgs, setMsgs] = useState<PeerMessage[] | null>(null);
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("peer_room_messages", { p_room: room.id, p_limit: 50 });
    if (error) return setErr(peerError(error));
    setMsgs([...(data ?? [])].reverse());
  }, [sb, room.id]);

  useEffect(() => {
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (fn: () => PromiseLike<{ error: { code?: string; hint?: string | null } | null }>, ok?: string) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    setErr(error ? peerError(error) : (ok ?? null));
    await load();
    return !error;
  };

  const warn = looksLikePersonalInfo(body);
  return (
    <div className="space-y-3" data-testid="peer-thread">
      <div className="flex items-center justify-between gap-2">
        <button className={btn} onClick={onBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Rooms
        </button>
        <button className={btn} onClick={async () => (await sb.rpc("peer_leave", { p_room: room.id }), await onLeft())}>
          Leave room
        </button>
      </div>
      <CrisisBanner />
      <Card>
        <CardHeader title={room.title} subtitle={room.description} icon={<Users className="h-5 w-5" />} />
        {err && (
          <p role="status" className="mb-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
            {err}
          </p>
        )}
        <ol className="space-y-3" aria-live="polite">
          {msgs === null ? (
            <li className="h-16 animate-pulse rounded-xl bg-surface-2" />
          ) : msgs.length === 0 ? (
            <li className="text-sm text-muted">No messages yet. What&apos;s helped you on days like this?</li>
          ) : (
            msgs.map((m) => (
              <li key={m.id} className="rounded-xl border border-line px-3 py-2" data-testid="peer-message">
                <p className="text-xs text-faint">
                  <span className="font-medium text-muted">{m.mine ? `${m.handle} (you)` : m.handle}</span> · {new Date(m.created_at).toLocaleString()}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body}</p>
                <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-faint">
                  {m.mine ? (
                    <button disabled={busy} onClick={() => act(() => sb.rpc("peer_delete_own", { p_message: m.id }), "Deleted.")} className="inline-flex items-center gap-1 hover:text-fg">
                      <Trash2 className="h-3 w-3" aria-hidden /> Delete
                    </button>
                  ) : (
                    <>
                      {reporting === m.id ? (
                        <span className="flex flex-wrap items-center gap-2">
                          Report as:
                          {REPORT_REASONS.map((r) => (
                            <button
                              key={r.id}
                              disabled={busy}
                              className="underline underline-offset-2 hover:text-fg"
                              onClick={() => (setReporting(null), act(() => sb.rpc("peer_report", { p_message: m.id, p_reason: r.id }), r.id === "crisis" ? "Thanks. If someone's in immediate danger, contact local emergency services." : "Thanks, reported."))}
                            >
                              {r.label}
                            </button>
                          ))}
                          <button onClick={() => setReporting(null)}>Cancel</button>
                        </span>
                      ) : (
                        <button onClick={() => setReporting(m.id)} className="inline-flex items-center gap-1 hover:text-fg">
                          <Flag className="h-3 w-3" aria-hidden /> Report
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={() => window.confirm(`Hide everything from ${m.handle}?`) && act(() => sb.rpc("peer_block_author", { p_message: m.id }), `Blocked ${m.handle}.`)}
                        className="inline-flex items-center gap-1 hover:text-fg"
                      >
                        <Ban className="h-3 w-3" aria-hidden /> Block
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))
          )}
        </ol>
        <form
          className="mt-4 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!body.trim() || warn) return;
            const sent = body;
            if (await act(() => sb.rpc("peer_post", { p_room: room.id, p_body: sent }))) setBody((b) => (b === sent ? "" : b));
          }}
        >
          <label htmlFor="peer-body" className="sr-only">
            Message as {handle}
          </label>
          <textarea
            id="peer-body"
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, MAX_MESSAGE))}
            rows={3}
            placeholder="Share what's helped. No links, contact details, or medical/food numbers."
            className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between gap-2 text-xs text-faint">
            <span>{warn ? <span className="text-coral">Remove links, emails or phone numbers before posting.</span> : `${body.length}/${MAX_MESSAGE}`}</span>
            <button className={primary} disabled={busy || !body.trim() || warn}>
              <Send className="h-4 w-4" aria-hidden />
              Post as {handle}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
