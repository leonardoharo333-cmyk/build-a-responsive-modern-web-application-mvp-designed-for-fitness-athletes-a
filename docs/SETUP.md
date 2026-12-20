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
2. Copy **Project URL**, **anon key** and **service_role key** into the env vars
   (Project Settings → API).

### Auth URLs (Authentication → URL Configuration)

| Setting | Value |
| --- | --- |
| Site URL | `https://YOUR-DOMAIN` (production, no trailing slash) |
| Redirect URLs | `https://YOUR-DOMAIN/auth/callback` · `https://YOUR-DOMAIN/auth/confirm` · `http://localhost:3000/auth/callback` · `http://localhost:3000/auth/confirm` |
| Vercel previews (optional) | `https://*-YOUR-TEAM.vercel.app/auth/callback` (Supabase allows `*` wildcards here) |

If a redirect URL is missing, Supabase silently sends people to the Site URL instead. Steady
catches that (middleware forwards a stray `?code=` to `/auth/callback`, and `#error_code=…`
fragments become a readable message on `/login`), but fix the list rather than rely on it.

### Email templates (Authentication → Email Templates)

Use the **same body for "Magic Link" and "Confirm signup"** (first-time sign-ins get the
latter). It sends both a code and a link to `/auth/confirm`:

```html
<h2>Sign in to Steady</h2>
<p>Your code: <strong style="font-size:22px;letter-spacing:4px">{{ .Token }}</strong></p>
<p>Type it into the tab where you asked to sign in. Or open this link on the same device:</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/">Continue to Steady</a></p>
<p>Didn't ask for this? You can ignore this email.</p>
```

Why this template, not the default `{{ .ConfirmationURL }}`:

- **The code works everywhere.** Mail apps (Gmail, Outlook, Instagram's in-app browser) often
  open links in their own browser, where the sign-in started in another one. Typing the code in
  the original tab always works.
- **`/auth/confirm` needs one tap**, so corporate link scanners that pre-open links can't use up
  the one-time token. It works in any browser (no PKCE cookie needed). It signs in the browser the
  link is opened in.
- The default template still works too (`/auth/callback` handles `?code=` and `?token_hash=`).

Also under **Authentication → Providers → Email**: keep email OTP length at 6 (the form accepts
6–10 digits) and expiry at 3600 s or less.

### Custom SMTP (required before real users)

Supabase's built-in sender is for testing only: it sends a few emails per hour, only reliably to
team addresses. Real sign-ins need your own SMTP (Authentication → SMTP Settings). With Resend:

| Field | Value |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | a Resend API key (can be the same as `RESEND_API_KEY`, or a separate sending-only key) |
| Sender | an address on your Resend-verified domain, e.g. `Steady <signin@YOUR-DOMAIN>` |

Then raise **Authentication → Rate Limits → emails per hour** to fit your expected sign-ups.
The default per-address limit (one email every 60 s) is what the login page's resend countdown
reflects.

## 2. Stripe

1. Create a product "Steady Plus" with a **recurring monthly price of $9.99**; put its
   `price_...` in `STRIPE_PRICE_ID`. `/pricing` reads the live Stripe price, so the page always
   matches what checkout charges; everywhere else shows `NEXT_PUBLIC_PRICE_LABEL` (default
   `$9.99/mo`). If you pick another amount, set that label to match.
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

### How reminders behave

- Each user picks a **local** time, days and optional quiet hours. Times are stored as local time
  + IANA time zone, so daylight-saving changes don't shift them.
- **Travel:** with "Follow me when I travel" on, the time zone updates to the device's zone each
  time the user opens Steady (8:00 stays 8:00 in Tokyo).
- The job runs **hourly**. A reminder for 08:00 goes out on the first run between 08:00 and
  09:30 local time, at most **once per local day**, and only if the user hasn't checked in yet,
  isn't in quiet hours, and has Plus or the trial. The 30 minutes of slack catch a late or skipped
  run instead of silently dropping that day's reminder.
- Expect it to arrive up to about an hour after the chosen time, not on the minute. A time inside
  the user's quiet hours never sends (Account warns about this).

### Which scheduler

| Option | Works? | Notes |
| --- | --- | --- |
| **GitHub Actions** (included: `.github/workflows/reminders.yml`) | Yes, free | Runs at :07 each hour. GitHub can delay scheduled runs (often 5–30 min, occasionally more) and **disables schedules in repos with no commits for 60 days**: re-enable under Actions if that happens. |
| **Vercel Pro** cron | Yes | Add `{"crons":[{"path":"/api/reminders/daily","schedule":"7 * * * *"}]}` to `vercel.json`, then delete the GitHub workflow so it doesn't run twice (that would still be safe; once-per-day is enforced). Vercel sends `Authorization: Bearer $CRON_SECRET` automatically. |
| **Vercel Hobby** cron | **No** | Hobby crons run at most **once per day**, at an unpredictable minute within the hour you choose. Only users whose reminder time falls in that hour would ever get one. |
| Any other scheduler (cron-job.org, Upstash QStash…) | Yes | `GET https://YOUR-DOMAIN/api/reminders/daily` hourly with header `Authorization: Bearer <CRON_SECRET>`. |

### Setup (GitHub Actions)

1. Repository → Settings → Secrets and variables → Actions: add `SITE_URL`
   (`https://YOUR-DOMAIN`) and `CRON_SECRET` (same value as in Vercel).
2. Actions → **Daily check-in reminders** → Run workflow (dry run is the default). The JSON
   summary shows who would get a reminder and why others were skipped.
3. Without `RESEND_API_KEY`, the endpoint logs masked emails instead of sending.

## 6. Policies

`/privacy`, `/terms` and `/refunds` are **templates** that describe what this app actually does
(data stored, processors, pause/refund mechanics). They show a "template" notice until
`NEXT_PUBLIC_SUPPORT_EMAIL` is set. Before taking payments: set a monitored inbox, and have the
pages reviewed for where you operate (the refund window and price-change notice are business
decisions; EU/UK consumers have extra withdrawal rights for subscriptions).

## 7. Launch checklist

**Env vars (Vercel → Settings → Environment Variables)**

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | sign-in, sync |
| `SUPABASE_SERVICE_ROLE_KEY` | billing routes, account deletion, reminder job (server only) |
| `NEXT_PUBLIC_SITE_URL` | email links, Stripe redirects |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | footer + policy pages |
| `NEXT_PUBLIC_PRICE_LABEL` | optional; default `$9.99/mo` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID` | billing |
| `STRIPE_COACH_PRICE_ID` | optional; leave empty (Coach stays "In development") |
| `RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, `CRON_SECRET` | reminders |

GitHub repository secrets: `SITE_URL`, `CRON_SECRET`.

**Stripe webhook events:** `checkout.session.completed`, `customer.subscription.created`,
`customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`,
`customer.subscription.resumed`.

**Live tests before real users** (none of these can run in CI; do them on the deployed site in
Stripe test mode):

1. Sign in with the code on desktop. Sign in on a phone by opening the email in the Gmail app
   (link opens in-app: expect the `/auth/confirm` button to work, or use the code).
2. Request two emails quickly: the login page should show the rate-limit message and countdown.
3. Sign out, save a check-in, sign in with "Add the check-ins…" ticked: it should appear in the
   account, and a day that already exists in the account should stay unchanged.
4. Checkout with `4242 4242 4242 4242` during the trial: billing should start when the trial
   ends (subscription status `trialing`). Then pause, resume, move to Free, Keep Plus, and open
   the portal. Check `profiles` updates after each, and the webhook log shows 2xx.
5. Card `4000 0000 0000 0341` (attaches, then fails on charge; use a Stripe test clock to reach
   the first charge after the trial): status `past_due`, features
   kept, "Update payment method" shown.
6. Delete a test account: subscription cancelled in Stripe, user gone from Supabase Auth.
7. Run the reminder workflow as a dry run, then for real with your own address and a reminder
   time in the current hour.

## Tests

```bash
npm test                      # unit: entitlement, reminders, Stripe webhook, summary, mapping
```

```bash
STEADY_DB_TEST_URL=postgres://postgres@localhost:5432/postgres npm run test:db   # RLS against a real Postgres
```
