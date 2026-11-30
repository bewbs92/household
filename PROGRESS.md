# Progress

## Current focus
Scheduled Web Push reminders (implemented; final database migration and GitHub secrets pending).

## Completed
- Installable PWA foundation; user confirmed install and offline app shell.
- Authenticated push subscription registration/removal; user confirmed this device registered.
- Service worker displays push payloads and handles notification clicks.
- Daily sender at `server/src/jobs/send-expiry-reminders.ts`: selects active items expiring today through two days ahead in `APP_TIMEZONE`, sends once per device/product/expiry date, records successful sends, removes subscriptions returning 404/410, and reports failed sends.
- GitHub Actions workflow runs at 02:37 UTC daily and supports manual dispatch. Concurrency prevents overlapping scheduled/manual runs.
- Added migration to deduplicate reminders per device/product/expiry date.
- Production build succeeds for server and client.

## Pending setup
- Apply `supabase/migrations/20261130000200_dedupe_push_per_device.sql` in Supabase.
- Add repository Actions secrets: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`.
- Set `VAPID_SUBJECT` to a real contact such as `mailto:<your-email>`; never commit private keys.
- Push workflow to the repository's default branch, then run it once manually from Actions to confirm delivery.
- GitHub scheduled jobs may be delayed during high load; scheduled time is approximate.

## Workflow failure fix
- GitHub Actions log showed `web-push` has no ESM default export. The sender now loads its CommonJS export using `createRequire`; production build passes. Commit and push this change before rerunning the workflow.
