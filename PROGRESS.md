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
## Scheduled sender verification
- User confirmed the manual GitHub Actions run completed successfully on `main`.
- The workflow still shows a Node 20 deprecation warning from checkout/setup-node action versions; it did not prevent the sender from succeeding.
- Check the job logs' sent/skipped counts to confirm whether this run delivered notifications; if no products were within the two-day window, sent may be zero.

## Resume refresh fix
- Inventory now refreshes when the installed app becomes visible, regains focus, or reconnects online. A request-in-flight guard prevents duplicate fetches when multiple resume events fire; tab navigation does not trigger fetching.

## Resume refresh throttling
- Resume/focus refresh now runs only when inventory is missing or older than 60 seconds. Returning online still triggers an immediate refresh. Build succeeds.

## Browser-tab fetch adjustment
- Removed window-focus refresh. On return from a hidden browser tab, inventory refresh now requires more than 60 seconds hidden and stale/missing data. Online reconnect still refreshes immediately; build succeeds.

## Auth refresh inventory fix
- Auth events now clear inventory only when the signed-in user changes, not on a token refresh for the same user.
- Initial product loading is keyed to user ID rather than access-token rotation, avoiding a list reset/re-fetch when returning to the app.
- Client production build succeeds.
