# Setup: Supabase, Stripe, Resend, Vercel

Steady works with **no configuration** (demo mode: data stays in the browser, no sign-in, no
billing). Each integration switches on when its variables are set. All variables are listed in
[`.env.example`](../.env.example).

## Free vs Plus: where it's enforced

| Always free (never locked, blurred or paywalled) | Plus / 14-day trial |
| --- | --- |
| Daily check-in (saved to the device if not synced) | Cloud sync across devices |
| Today's readiness status + training swap | 28- and 90-day trend views |
| All 5 flags with explanations | 28/90-day coach summary + CSV |
| Rest-Day Permission, streaks paused on Yellow/Red | Reminder schedules (days, quiet hours, time zone) |
| `/method`, Support drawer | 3-day deload content planner |
| 7-day trends + 7-day printable summary | Coach tier: roster (placeholder, `plan_tier = 'coach'`) |
| Export all data (JSON), delete history/account | |

**Important design rule:** the readiness engine always runs on *all* stored data (28 days are
needed for ACWR). The free 7-day limit is a *display* window only. Limiting the data instead
would pin ACWR at ~1.0 and silently disable the overuse and load flags for free users.

### Entitlement keys

Everything reads from `public.profiles` (written only by the Stripe webhook / billing routes via
the service role; users cannot update these columns, enforced by column grants and tested in
`tests/db-rls.test.ts`):

| Column | Source | Meaning |
| --- | --- | --- |
| `trial_ends_at` | set at sign-up (`now() + 14 days`) | App trial, no card needed |
| `subscription_status` | Stripe `subscription.status` | `active`, `trialing`, `past_due` = entitled |
| `plan_tier` | price on the subscription | `plus`, or `coach` when it matches `STRIPE_COACH_PRICE_ID` |
| `billing_paused`, `pause_resumes_at` | Stripe `pause_collection` | Paused = free tier, history kept |
| `cancel_at_period_end`, `current_period_end` | Stripe | "Move to Free at period end" |
| `stripe_customer_id`, `stripe_subscription_id` | checkout / webhook | Links account to Stripe |

Rules (same in SQL `has_active_access()` and TypeScript `lib/entitlement.ts`):
`entitled = (status in active|trialing|past_due AND NOT billing_paused) OR trial_ends_at > now()`.

- `past_due` stays entitled during Stripe's retry window (no punishing a declined card).
- Signed-in users without access are in **cloud read-only** mode: synced history stays readable,
  new check-ins save to the device and sync automatically if they subscribe or resume.
- Subscribing during the app trial carries the remaining trial into Stripe (`trial_end`), so
  billing starts when the trial would have ended (if more than 48 h remain).

## 1. Supabase

1. Create a project. In **SQL Editor**, run
   [`supabase/migrations/20261220000000_init.sql`](../supabase/migrations/20261220000000_init.sql)
   (or `supabase db push` with the CLI).
2. **Authentication → URL Configuration**: Site URL = your production URL. Add redirect URLs
   `https://YOUR-DOMAIN/auth/callback` and `http://localhost:3000/auth/callback` (and your Vercel
   preview pattern if you use previews).
3. **Authentication → Email Templates → Magic Link**: include the 6-digit code so sign-in works
   when the link opens on another device, e.g.
   `<p>Your code: <strong>{{ .Token }}</strong></p><p><a href="{{ .ConfirmationURL }}">Sign in</a></p>`.
   Do the same for **Confirm signup** (new users get that template).
4. Supabase's built-in email sender is heavily rate-limited. For real users, set **custom SMTP**
   (Resend offers SMTP) under Authentication → SMTP Settings.
5. Copy **Project URL**, **anon key** and **service_role key** into the env vars.

## 2. Stripe

1. Create a product "Steady Plus" with a recurring price; put its `price_...` in `STRIPE_PRICE_ID`.
   Optional: a Coach price in `STRIPE_COACH_PRICE_ID`.
2. **Developers → Webhooks → Add endpoint**: `https://YOUR-DOMAIN/api/stripe/webhook`, events:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`.
   Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
3. **Settings → Billing → Customer portal**: enable it (payment methods, invoices, cancellation).
   Pause and "move to Free" are handled in Steady's own Account page via the API.
4. Local testing: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## 3. Resend (reminder emails)

1. Verify your sending domain in Resend; set `REMINDER_FROM_EMAIL` to an address on it.
2. Create an API key → `RESEND_API_KEY`. Without it, reminders are logged (masked) instead of sent.

## 4. Vercel

1. Import the GitHub repo. Framework preset: Next.js. No build settings needed.
2. Add the env vars (Production + Preview). Set `NEXT_PUBLIC_SITE_URL` to the production URL.
3. Redeploy after changing any `NEXT_PUBLIC_*` value.

## 5. Reminder scheduler

Reminders need an **hourly** trigger (each user's time is local). Vercel Hobby crons run once a
day, so this repo ships `.github/workflows/reminders.yml`:

- Add repository secrets `SITE_URL` and `CRON_SECRET` (same value as the Vercel env var).
- Test with **Actions → Daily check-in reminders → Run workflow** (dry run by default).
- Caveats: GitHub may delay scheduled runs by several minutes, and disables schedules in repos
  with no activity for 60 days. On Vercel Pro you can use a `vercel.json` cron
  (`"schedule": "7 * * * *"`, path `/api/reminders/daily`) instead.

## Tests

```bash
npm test                      # unit: entitlement, reminders, Stripe webhook, summary, mapping
```

```bash
STEADY_DB_TEST_URL=postgres://postgres@localhost:5432/postgres npm run test:db   # RLS against a real Postgres
```
