/**
 * Reminder channels. Email is live (lib/mailer). Web push is scaffolded only:
 * the `push_subscriptions` table exists and the UI shows it as "coming soon".
 *
 * To finish web push: generate VAPID keys, add a service worker that calls
 * pushManager.subscribe(), store the subscription in push_subscriptions, and
 * implement PushSender with the `web-push` package in the cron.
 */
export type ReminderChannel = "email" | "push";

export interface PushSender {
  send(subscription: { endpoint: string; p256dh: string; auth: string }, payload: { title: string; body: string; url: string }): Promise<void>;
}

export const PUSH_AVAILABLE = false;
