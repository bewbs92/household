# Learning notes

## Node.js and Express
Node.js runs JavaScript/TypeScript outside the browser. Express maps HTTP requests to middleware and handlers. Middleware runs in order: JSON parsing, route matching, authentication/validation, then controller work. Centralized handlers provide consistent 404 and 500 responses.

## Supabase Auth, bearer tokens, and RLS
The React app signs in with Supabase Auth and receives an access token. It sends the token to Express in `Authorization: Bearer <token>`. Server middleware calls Supabase Auth `getUser(token)` to verify the token and identify the user. It creates a request-specific Supabase client that forwards the same token to Postgres. Policies use `auth.uid()` to limit rows to each user's `user_id`. The service-role key bypasses RLS and is not used for normal inventory requests.

## Inventory API data flow
The UI sends JSON to `/api/v1/products`. Express checks the token and validates product fields before a controller makes a Supabase query. Supabase applies the user's RLS policies. `POST` creates (`201`), `PATCH` updates (`200`), and `DELETE` removes (`204`). Invalid input returns `400`, auth failures return `401`, and missing or inaccessible products return `404`.

In local development, Vite proxies `/api` to the Express server. The browser sees a same-origin request to the Vite page, so PATCH and authenticated JSON requests do not need a browser CORS preflight. In production, Vercel serves the client and exposes the Express app through the `/api` function on the same domain, so no separate API URL is required.

The Vite client uses in-page state navigation and does not need a catch-all SPA rewrite. A catch-all rewrite to `index.html` can intercept API POST routes on Vercel, so the deployment config leaves it out and lets API functions handle API requests. Nested API paths have explicit Vercel functions because the wildcard API function did not match deeper paths in production.

The Vercel function entry dynamically imports the Express app inside the request handler. This keeps Vercel's CommonJS function wrapper from calling `require()` on the server workspace's ES module. `web-push` v4 is also ESM and exposes named functions rather than a default export; the sender uses those named exports. The reminder module loads only after the protected cron endpoint authenticates its request, so ordinary API startup does not depend on VAPID or scheduler secrets.

For action feedback, a small CSS spinner avoids relying on a special text glyph that can display as a broken character in some environments.

On mobile app wrappers, check Web Push support before awaiting `navigator.serviceWorker.ready`; otherwise an unsupported or unstarted service worker can make the enable action appear stuck. Show errors in the UI and bound the readiness wait so the user gets a useful next step.

For mobile entry forms, focus the first field, preserve a useful recent selection, keep the submit action reachable while scrolling, and provide both relative expiry wording and the actual date. Visible, dismissible save notices help users distinguish a completed save from a slow request.

## Expiry calculations
Product dates are calendar dates, not moments in time. The client formats today's date in the user's local timezone and compares ISO date strings at UTC midnight to get a stable whole-day difference. Active products from today through two days ahead count as expiring soon; past dates count as expired and are excluded from the expiring-soon group.

## PWA foundation
The web app manifest describes Pantrykeeper's name, icon, colors, and standalone display mode. A service worker runs separately from the page and caches the app shell and built assets so the interface can reopen offline after a successful online visit. The service worker deliberately skips cross-origin Supabase and API requests; authentication and inventory remain network-dependent, so no private product data is stored in the browser cache.

## Web Push subscription flow
The browser asks for notification permission only after a user action, waits for the service worker, then calls `PushManager.subscribe()` with the public VAPID key. The subscription contains a unique endpoint and encryption keys. The client sends it with its Supabase access token; Express verifies that token and stores the subscription under the signed-in user. The VAPID private key stays on the server. The service worker receives push events and displays notifications. The scheduled sender and its use of the deduplication log are implemented separately.

When the app starts for a signed-in account, it also checks whether this browser already has a local subscription and syncs it to the server. This matters because a browser subscription can survive app restarts while the server row is missing; the server can only send notifications to subscriptions it has stored.

## Scheduled reminder sender
Supabase Cron calls a protected Vercel API endpoint every five minutes. That endpoint runs the reminder sender, which uses a server-only Supabase secret key to read each account's reminder time and IANA timezone, then checks active products and subscriptions once the account's local time is due. `web-push` encrypts and sends each push using the VAPID key pair. Per-device/product/expiry records prevent duplicate pushes, while a per-account/local-date run record prevents repeat processing. Supabase Cron may have a small delay, so delivery is approximate. Push providers return 404/410 for expired endpoints, which the sender removes. The GitHub Actions workflow is manual-only for troubleshooting.

Reminder preferences live in an RLS-protected table. The authenticated API only reads or writes the signed-in user's row. The browser supplies its IANA timezone when preferences are first loaded; the preferred clock time is stored separately and remains a local wall-clock time.

## Refreshing after an app resumes
Installed apps can be suspended by the browser or operating system. The app listens for page visibility, window focus, and network reconnect events, then refreshes inventory when it resumes. A ref-based in-flight guard lets several resume events trigger at once without sending duplicate requests; ordinary dashboard tab changes do not cause a fetch.

## Dashboard summary filters
The dashboard summary cards are buttons with `aria-pressed` to expose the current selection to assistive technology. Each card selects a local filter over the already-loaded product list; it does not make another API request. The selected metric controls the list, heading, and empty-state message.

## Food categories
The product form offers a controlled list of food categories. The three most recently chosen categories are kept in browser local storage under the signed-in user's ID and shown in a Recent group. The category itself remains the existing text value in the database, so the dropdown does not require a schema migration.

## AI recipe suggestions and cooking history
The browser sends only the meal category and the signed-in user's bearer token. The server uses that token to read the caller's pantry under Supabase RLS, excludes inactive, expired, and empty items, and sends the allowed product IDs, expiry dates, amounts, and units to OpenAI. The API key stays in the server environment. OpenAI's structured JSON response is not trusted by itself: the server checks that every ingredient ID belongs to the available pantry and that each requested amount and unit matches current inventory before returning it. Cooking history stores a snapshot so a recipe remains readable after pantry records change. Each user's history and preference row is isolated by RLS. Marking a recipe cooked only records history; it does not automatically change pantry stock.

## Product quantity units
Product quantities store a numeric amount and a unit (`g`, `ml`, or `pcs`). Existing gram values migrate to amount plus `g`. The legacy grams column remains synchronized for gram records and is null for millilitre/piece records, so older API clients cannot mistake a count for a mass. Recipe generation does not convert units; the server checks the AI output against the inventory unit and amount.

## Recipe types and variety
Structured recipe output requires a truthful `recipe_type`: `indian`, `international`, or `quick_easy`. The prompt requests one adult serving, distinct recipes, and independent inventory checks because only one recipe will be chosen. Existing server-side ownership, expiry, amount, unit, and product ID validation still applies after generation; the type is validated too.

Recipe requests include a selected serving count from one through four and a dietary preference. For vegetarian requests the server filters obvious meat, seafood, fish, and egg inventory entries before sending the context to the model, and also instructs it not to add those ingredients. Quantity validation still checks every generated amount against the remaining eligible inventory.
