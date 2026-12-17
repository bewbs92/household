# Progress

## Current focus
AI-powered meal suggestions and cooked-recipe history (implementation complete; Supabase migration and OpenAI key setup pending).

## Completed
- Installable PWA foundation; user confirmed install and offline app shell.
- Authenticated push subscription registration/removal; user confirmed this device registered.
- Service worker displays push payloads and handles notification clicks.
- Sender at `server/src/jobs/send-expiry-reminders.ts`: checks each account's local reminder time and expiry date, sends once per device/product/expiry date, records successful sends, removes subscriptions returning 404/410, and reports failed sends.
- Supabase Cron calls the protected Vercel reminder endpoint every five minutes. A per-account, per-local-day run log prevents repeated processing. GitHub Actions is manual-only to avoid frequent runner usage.
- Settings lets each signed-in user choose a reminder time. The default is 09:00 in the detected browser time zone; preferences are account-scoped and protected with RLS.
- Product form now uses a CSS spinner and plain “Saving...” text while an item is being submitted, avoiding a malformed loading glyph.
- Push setup checks Web Push support before waiting for a service worker, requests permission from the button action, times out if the worker never starts, and displays the result in Settings for APK/browser troubleshooting.
- UX update: add form focuses the food name, defaults to the most recent category, and keeps its save action visible in the mobile sheet. Product cards pair relative expiry wording with the calendar date; app notices confirm success and surface errors. Filter and item-action targets are larger on touch screens.
- Added migration to deduplicate reminders per device/product/expiry date.
- Production build succeeds for server and client.

## Pending setup
- Apply `supabase/migrations/20261207000100_add_reminder_preferences.sql` in Supabase.
- Connect the repository to Vercel with the repository root as the project root; configure the listed client and server environment variables once in Vercel.
- Enable Supabase `pg_cron`, `pg_net`, and Vault; save the production Vercel URL and shared cron secret in Vault, then run `supabase/cron/schedule-expiry-reminders.sql`.
- Commit and push the changes to the production branch to deploy. Vercel will deploy future pushes automatically.
- Supabase Cron checks every five minutes. The selected reminder time is approximate and delivery may be a few minutes later.
- Deployment troubleshooting: removed the Vercel SPA catch-all rewrite after a scheduled POST returned 405. Runtime logs identified CommonJS `require()` calls against ESM modules; the API entry now dynamically imports the Express app, and the sender uses `web-push` v4 named ESM imports. The reminder sender is loaded only when the protected cron route runs, so missing reminder-only values do not stop the regular API from starting. Production returned Vercel's platform 404 for nested paths, so explicit functions now cover reminders, products (including item IDs), notification preferences, and push subscriptions; redeploy and verify these routes.

## Workflow failure fix
- GitHub Actions log showed `web-push` has no ESM default export. The sender now calls its named ESM exports; the server build passes.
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

## Push subscription reconciliation
- On sign-in, the client now checks for an existing browser push subscription and posts it to the authenticated API so it is saved in `push_subscriptions` for the current account.
- This repairs the mismatch where Chrome had a local subscription and Settings showed notifications enabled, but the server had no device subscription to target.
- Client production build succeeds. Refresh the installed app while signed in, then verify a subscription row before rerunning the GitHub Actions workflow.

## Dashboard simplification
- Removed the dashboard's All items tab; the Home dashboard now focuses on items expiring soon. Full search and inventory browsing remain under Inventory.
- Refined dashboard spacing, metric cards, expiry section hierarchy, and product card hover treatment. The layout stays three-column and touch-friendly on mobile, and uses the wider viewport for a compact six-metric row on desktop.
- Dashboard metric cards are now keyboard-accessible filters for active, expiring, expired, fresh, consumed, and discarded products. The list heading and empty state update to match the selected metric.
- Replaced corrupted close-button text in the product dialog with the existing SVG close icon; clicking it still dismisses the dialog.

## Food category dropdown
- Product forms use a fixed list of food categories instead of free-text entry. The three most recently selected categories appear in a Recent group, saved locally per account.
- Existing category labels on older products remain selectable while editing those products, so this UI change does not rewrite stored inventory data.

## Product edit CORS preflight
- Made the API's allowed CORS methods explicit, including `PATCH`, and allowed the authorization/content-type headers used by the client.
- A local OPTIONS preflight check returns PATCH in `Access-Control-Allow-Methods`; restart the API process so the updated configuration is active.
- Development client requests use Vite's same-origin `/api` proxy to the local server, avoiding browser CORS preflights during local editing. Vercel serves the API under the same domain in production, so leave `VITE_API_URL` unset there.

## Suggest Food
- Added a meal picker for Breakfast, Lunch, Dinner, and Snacks and recipe cards with cuisine, timings, measured ingredient quantities, and cooking steps.
- The authenticated server reads the current user's active, non-expired pantry items and requests strict structured JSON from OpenAI. Each suggestion is checked against the user's real product IDs and available quantities; invalid suggestions are omitted.
- Added “I Cooked This” with optional rating, feedback, and modifications, plus a Cooked tab for saved recipe snapshots.
- Added RLS-protected cooked-recipe and future preference tables. No AI personalization or pantry quantity deduction is performed.
- Pending: apply `supabase/migrations/20261211000100_add_cooked_recipes.sql`, set server-side `OPENAI_API_KEY` locally and in Vercel, then deploy.

## Quantity units
- Product add/edit now accepts an amount with `g`, `ml`, or `pcs`; old records are preserved as grams.
- The API accepts both the new amount/unit pair and legacy grams requests. Recipe suggestions and cooked-recipe snapshots retain the tracked unit and are checked against current inventory amount and unit.
- Pending: apply `supabase/migrations/20261212000100_add_product_quantity_units.sql` in Supabase, then rebuild/redeploy.

## Recipe variety
- Recipe output now requires an `indian`, `international`, or `quick_easy` type, shown as a label on each suggestion card.
- Prompt asks for three meaningfully different one-adult-serving recipes, each evaluated independently against the full inventory, with practical substitutions explained in `availability_note`.
- Existing model, token limit, inventory, expiry, amount, unit, and product ID checks are unchanged. Client and server builds succeed.
- Added 1–4 serving selection and Vegetarian/Non-vegetarian radios. The server applies the selected serving count in the prompt and excludes meat, seafood, fish, and eggs from vegetarian generation context; recipe cards show the serving count and selection.
