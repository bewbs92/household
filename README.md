# Food Expiry Tracker

A private household inventory for tracking grocery and homemade food expiry dates. The application uses a React + TypeScript PWA, a Node.js + Express API, and Supabase Auth/PostgreSQL.

## Current status

The private household inventory, PWA, authenticated push subscriptions, and scheduled expiry reminder sender are implemented. Product cards show relative expiry wording and the calendar date; the mobile add form remembers the last category and keeps its save action reachable. Settings reports push support or setup errors on the current device, and save notices confirm completed actions. See [PROGRESS.md](PROGRESS.md) for migration and deployment steps.

## Development

Requirements: Node.js 20+ and npm.

1. Run `npm install` from the repository root.
2. Run `npm run dev` to start the API and web development server together.
3. Open `http://localhost:5173` for the Vite frontend. The API health endpoint is `http://localhost:3000/health`.

To run services in separate terminals, use `npm run dev:server` and `npm run dev:client`.

## Installable app

The client includes a web app manifest and service worker. During development, run `npm run dev` and open the Vite URL in a supported browser; over a deployed site, use HTTPS. Use the browser's install option to install Pantrykeeper. The service worker caches the app shell and static assets only. Supabase authentication and inventory requests require a network connection; no private inventory data is cached offline.

## Push reminders

A local VAPID key pair is generated once with `node scripts/generate-vapid.mjs` and stored in the ignored root `.env`; do not regenerate after subscriptions exist. The public key is exposed to the client as `VITE_VAPID_PUBLIC_KEY`, while the private key stays server-side as `VAPID_PRIVATE_KEY`.

The owner can set a daily reminder time in Settings. The default is 9:00 AM in the account's detected IANA time zone. Supabase Cron checks every five minutes and processes each account once per local calendar day, at or after its chosen time. It sends reminders for active food expiring today through two days ahead, once per device/product/expiry date. Delivery can be a few minutes later than the selected time.

## Suggest Food and cooked recipes

Apply `supabase/migrations/20261211000100_add_cooked_recipes.sql` in the Supabase SQL Editor before using recipe history. Add `OPENAI_API_KEY` to the root `.env` for local development and to the Vercel project's server environment variables for production. Keep it server-side: do not name it `VITE_OPENAI_API_KEY` or put it in client code. `OPENAI_MODEL` is optional and defaults to `gpt-4.1-mini`.

The signed-in client sends the selected meal category to the authenticated Express API. The server reads only that user's active, non-expired products, sends product IDs and available amounts with their recorded units to OpenAI's structured-output API, then checks every returned product ID, unit, and required amount against inventory before returning recipes. Suggestions aim for Indian, International, and Quick & Easy types, each assessed independently for one adult serving. Suggestions contain no assumed staples. Marking a recipe cooked saves a snapshot and optional rating, feedback, and modifications; it does not subtract pantry quantities. Cooked recipe rows and future preference fields are protected by Supabase row-level security.

## Product quantity units

The add/edit form supports grams (`g`), millilitres (`ml`), and pieces (`pcs`). Existing quantities are migrated as grams. Apply `supabase/migrations/20261212000100_add_product_quantity_units.sql` in the Supabase SQL Editor before deploying this version. New APIs store the amount and unit separately; a legacy grams field remains synchronized for older clients. Recipe suggestions retain the item's recorded unit and never convert between units.

## Deploy to Vercel

The repository is configured as one Vercel project: Vercel serves the Vite app and runs the Express API from `api/[...path].ts`. Explicit functions under `api/v1/` and `api/internal/` cover nested product, preferences, push subscription, and scheduled reminder routes. Set the Vercel project root to the repository root and let it use the checked-in `vercel.json`. Connect the Git repository; future pushes to the production branch deploy automatically. No separate API URL is needed because the app calls `/api` on the same domain. Leave `VITE_API_URL` unset in Vercel so the app uses this same-domain API. The client uses in-page navigation, so the config does not need a catch-all rewrite that could intercept API POST requests.

Add these environment variables in the Vercel project settings (Production, and Preview if desired). They are configured once and apply to future deployments:

| Variable | Used by | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Client build | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client build | Supabase publishable/anon key |
| `VITE_VAPID_PUBLIC_KEY` | Client build | Public key matching the server's VAPID pair |
| `SUPABASE_URL` | Server | Same Supabase project URL |
| `SUPABASE_ANON_KEY` | Server | Supabase publishable/anon key, used to verify signed-in users |
| `SUPABASE_SECRET_KEY` | Server only | Supabase server-side secret key; never use a `VITE_` prefix |
| `VAPID_PUBLIC_KEY` | Server | Public key matching the client key |
| `VAPID_PRIVATE_KEY` | Server only | Private VAPID key; never use a `VITE_` prefix |
| `VAPID_SUBJECT` | Server | A real `mailto:` or HTTPS contact |
| `REMINDER_CRON_SECRET` | Server only | A long random value shared with Supabase Vault |

Do not commit these values. If a server-side Supabase key was previously shared in chat or committed, rotate it in Supabase and put the replacement in Vercel. Never expose the replacement in the browser or source code.

## Configure Supabase Cron once

1. Apply `supabase/migrations/20261207000100_add_reminder_preferences.sql` in the Supabase SQL Editor if it has not already been applied.
2. Enable the `pg_cron`, `pg_net`, and Vault extensions in Supabase.
3. In Supabase Vault, create `vercel_app_url` with the production Vercel URL (no trailing slash) and `reminder_cron_secret` with exactly the same random value as Vercel's `REMINDER_CRON_SECRET`.
4. Run `supabase/cron/schedule-expiry-reminders.sql` in the SQL Editor.

The GitHub Actions workflow is now manual-only. Supabase Cron owns the regular schedule, so GitHub Actions does not run every five minutes. Use the workflow's manual dispatch only for troubleshooting.
