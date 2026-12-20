# Apple Watch / HealthKit: native bridge plan

**Status: not built.** This is the plan and the hooks that are already in place.

## Why a native shell

Apple Health data (including everything an Apple Watch records) is only readable through the
HealthKit framework in a native iOS app. Safari, home-screen web apps (PWAs) and any website
cannot read it, and there's no permission prompt a web page can show. So "connect Apple
Watch" on the web isn't possible. The options are:

1. **Now:** export from the Health app (or an iOS Shortcut that writes
   `date,sleep_hours,resting_hr,hrv` CSV) and import it in Settings → Wearables & imports.
2. **Later:** a thin native iOS app that wraps this site and adds HealthKit.

## Native shell (Capacitor) outline

1. `npm i @capacitor/core @capacitor/ios && npx cap init Steady com.yourco.steady`, set
   `server.url` to the production site (the app is the website; no separate UI to maintain).
2. Add a small Swift plugin (or a maintained HealthKit Capacitor plugin you've audited) that:
   - requests read access to `sleepAnalysis`, `restingHeartRate`, `heartRateVariabilitySDNN`;
   - returns one row per day: total asleep hours for the night ending that morning, the day's
     resting HR, and HRV;
   - is exposed to the page as `window.SteadyHealthBridge` (`lib/wearables/healthkitBridge.ts`
     defines the interface and `isNativeIOS()`).
3. The page writes those rows with `provider = 'apple_health'` (RLS already allows the signed-in
   user to insert/update only their own `apple_health` and `manual_import` rows). Prefill then
   works exactly as for Oura/WHOOP: per-source baseline, deltas, user override.
4. Note: Apple reports HRV as **SDNN**, not RMSSD. Store it separately (add a column) rather
   than in `hrv_rmssd_ms`; it isn't used by the engine either way.

## Deep links and install prep (already in this repo)

- `public/manifest.webmanifest` + icon: installable PWA (still no HealthKit).
- `public/.well-known/apple-app-site-association`: universal links for `/auth/*` (magic links
  open in the app), `/check-in` (reminders) and the wearable OAuth callbacks. **Replace
  `TEAMID0000.com.example.steady` with your Apple Team ID and bundle id** before shipping, and
  add the Associated Domains entitlement `applinks:YOUR-DOMAIN` in Xcode.
- Served as `application/json` via `next.config.ts` headers.

## App Store notes

HealthKit apps need a privacy policy that covers health data, must not use HealthKit data for
advertising, and must explain the purpose in `NSHealthShareUsageDescription`. Update
`/privacy` before submitting.
