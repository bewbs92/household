# Food Expiry Tracker

A private household inventory for tracking grocery and homemade food expiry dates. The application uses a React + TypeScript PWA, a Node.js + Express API, and Supabase Auth/PostgreSQL.

## Current status

The initial workspace scaffold and Express health endpoint are running. See [PROGRESS.md](PROGRESS.md) for milestone status.

## Development

Requirements: Node.js 20+ and npm.

1. Run `npm install` from the repository root.
2. Run `npm run dev` to start the API and web development server together.
3. Open `http://localhost:5173` for the Vite frontend. The API health endpoint is `http://localhost:3000/health`.

To run services in separate terminals, use `npm run dev:server` and `npm run dev:client`.

## Installable app

The client includes a web app manifest and service worker. During development, run `npm run dev` and open the Vite URL in a supported browser; over a deployed site, use HTTPS. Use the browser's install option to install Pantrykeeper. The service worker caches the app shell and static assets only. Supabase authentication and inventory requests require a network connection; no private inventory data is cached offline.

## Push reminder setup (subscription foundation)

A local VAPID key pair is generated once with `node scripts/generate-vapid.mjs` and stored in the ignored root `.env`; do not regenerate after subscriptions exist. The public key is exposed to the client as `VITE_VAPID_PUBLIC_KEY`, while the private key stays server-side as `VAPID_PRIVATE_KEY`. Apply the migration under `supabase/migrations` before enabling reminders in Settings. Restart the dev server after changing environment variables. Scheduled sending and deduplication processing are a later step; this setup only registers devices and handles incoming push messages.

## Scheduled expiry reminders

The daily sender runs from `.github/workflows/expiry-reminders.yml` at 02:37 UTC (08:07 Asia/Kolkata). It sends one reminder per active product/device/expiry date when the product expires today through two days from today, and removes expired push subscriptions. GitHub schedule events can be delayed during high load and only run when the workflow is on the repository's default branch.

Before enabling the workflow:

1. Apply the new SQL migration in `supabase/migrations` in order.
2. Add repository Actions secrets: `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Supabase server-side secret key), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a real `mailto:` or HTTPS contact).
3. Push the workflow to the default branch and use **Actions ? Daily expiry reminders ? Run workflow** for a first run.

Private keys belong in GitHub Actions secrets and the ignored local `.env`, never in source control. GitHub Actions free usage depends on account/repository plan and usage; check current [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) if the zero-cost target is strict.
