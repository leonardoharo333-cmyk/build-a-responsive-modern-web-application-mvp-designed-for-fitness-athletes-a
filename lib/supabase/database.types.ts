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
  created_at: string;
  updated_at: string;
}

export type CheckInInsert = Omit<CheckInRow, "id" | "user_id" | "created_at" | "updated_at"> & { user_id?: string };

type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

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
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
