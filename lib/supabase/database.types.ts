/**
 * Hand-written types for supabase/migrations. Keep in sync with the SQL, or replace with
 * `supabase gen types typescript --linked > lib/supabase/database.types.ts`.
 */
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export type PlanTier = "plus" | "coach";

export type ProfileRow = {
  id: string;
  email: string | null;
  vibe: "editorial" | "iron" | "road";
  soften_on_risk: boolean;
  rest_day_permission: boolean;
  reminder_enabled: boolean;
  reminder_time_local: string; // "HH:MM:SS"
  timezone: string;
  reminder_time_utc: string | null;
  reminder_channel: "email" | "push";
  reminder_days: number[];
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  follow_device_timezone: boolean;
  plan_tier: PlanTier | null;
  subscription_status: SubscriptionStatus | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  billing_paused: boolean;
  pause_resumes_at: string | null;
  trial_ends_at: string;
  last_reminded_on: string | null;
  created_at: string;
  updated_at: string;
}

/** Columns the `authenticated` role is allowed to update (column-level grant). */
export type ProfilePreferences = Pick<
  ProfileRow,
  | "vibe"
  | "soften_on_risk"
  | "rest_day_permission"
  | "reminder_enabled"
  | "reminder_time_local"
  | "timezone"
  | "reminder_channel"
  | "reminder_days"
  | "quiet_hours_start"
  | "quiet_hours_end"
  | "follow_device_timezone"
>;

export type CheckInRow = {
  id: string;
  user_id: string;
  date: string;
  duration_min: number;
  rpe: number;
  modality: "strength" | "cardio_plyo" | "mobility" | "rest";
  sleep_hours: number;
  sleep_quality: number;
  resting_hr: number | null;
  mood: number;
  soreness: Record<string, number>;
  fueling: "fueled_well" | "slightly_under" | "running_on_empty";
  rest_day_guilt: boolean;
  illness: string[];
  sleep_source: ValueSource;
  resting_hr_source: ValueSource;
  wearable_provider: WearableProvider | null;
  /** Engine band at save time; used only for peer-room matching. */
  readiness_status: "green" | "yellow" | "red" | null;
  created_at: string;
  updated_at: string;
}

export type CheckInInsert = Omit<CheckInRow, "id" | "user_id" | "created_at" | "updated_at" | "sleep_source" | "resting_hr_source" | "wearable_provider" | "readiness_status"> &
  Partial<Pick<CheckInRow, "sleep_source" | "resting_hr_source" | "wearable_provider" | "readiness_status">> & { user_id?: string };

/** Client-visible columns only (token columns are not granted to app users). */
export type WearableConnectionStatusRow = {
  id: string;
  user_id: string;
  provider: "oura" | "whoop";
  status: "active" | "needs_reauth" | "revoked" | "error";
  scopes: string[];
  connected_at: string;
  last_synced_at: string | null;
  last_error: string | null;
};

/** Full row: service role only. */
export type WearableConnectionRow = WearableConnectionStatusRow & {
  provider_user_id: string | null;
  access_token_enc: string;
  refresh_token_enc: string | null;
  token_key_version: number;
  token_expires_at: string | null;
};

export type WearableMetricRow = {
  id: string;
  user_id: string;
  date: string;
  provider: WearableProvider;
  sleep_hours: number | null;
  sleep_score: number | null;
  resting_hr: number | null;
  hr_measure: "lowest_sleep" | "average_sleep" | "morning_spot" | "resting_daily" | null;
  hrv_rmssd_ms: number | null;
  sync_status: "synced" | "partial" | "pending" | "error";
  source_attribution: string;
  synced_at: string;
};
export type WearableMetricInsert = Omit<WearableMetricRow, "id" | "user_id" | "synced_at" | "sync_status"> & Partial<Pick<WearableMetricRow, "user_id" | "sync_status">>;

export type PeerMessage = { id: string; handle: string; body: string; created_at: string; mine: boolean };

type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

import type { ValueSource, WearableProvider } from "../types";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "12" };
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow> & { id: string };
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      check_ins: {
        Row: CheckInRow;
        Insert: CheckInInsert;
        Update: Partial<CheckInInsert>;
        Relationships: [];
      };
      wearable_connections: {
        Row: WearableConnectionRow;
        Insert: Omit<WearableConnectionRow, "id" | "status" | "scopes" | "connected_at" | "last_synced_at" | "last_error" | "token_key_version" | "token_expires_at"> &
          Partial<Pick<WearableConnectionRow, "status" | "scopes" | "last_synced_at" | "last_error" | "token_key_version" | "token_expires_at">>;
        Update: Partial<WearableConnectionRow>;
        Relationships: [];
      };
      wearable_daily_metrics: {
        Row: WearableMetricRow;
        Insert: WearableMetricInsert;
        Update: Partial<WearableMetricInsert>;
        Relationships: [];
      };
      peer_rooms: {
        Row: { id: string; title: string; description: string; sort: number };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      push_subscriptions: {
        Row: PushSubscriptionRow;
        Insert: Omit<PushSubscriptionRow, "id" | "user_id" | "created_at"> & { user_id?: string };
        Update: Partial<PushSubscriptionRow>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      has_active_access: { Args: { uid?: string }; Returns: boolean };
      peer_opt_in: { Args: { p_handle: string; p_confirmed_adult: boolean }; Returns: string };
      peer_my_profile: { Args: Record<string, never>; Returns: { handle: string | null; joined_rooms: string[]; eligible_rooms: string[] }[] };
      peer_opt_out: { Args: Record<string, never>; Returns: undefined };
      peer_join: { Args: { p_room: string }; Returns: undefined };
      peer_leave: { Args: { p_room: string }; Returns: undefined };
      peer_post: { Args: { p_room: string; p_body: string }; Returns: string };
      peer_room_messages: { Args: { p_room: string; p_before?: string | null; p_limit?: number }; Returns: PeerMessage[] };
      peer_delete_own: { Args: { p_message: string }; Returns: undefined };
      peer_report: { Args: { p_message: string; p_reason: string; p_note?: string | null }; Returns: undefined };
      peer_block_author: { Args: { p_message: string }; Returns: undefined };
      peer_clear_blocks: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
