# Learning notes

## Node.js and Express
Node.js runs JavaScript/TypeScript outside the browser. Express maps HTTP requests to middleware and handlers. Middleware runs in order: JSON parsing, route matching, authentication/validation, then controller work. Centralized handlers provide consistent 404 and 500 responses.

## Supabase Auth, bearer tokens, and RLS
The React app signs in with Supabase Auth and receives an access token. It sends the token to Express in `Authorization: Bearer <token>`. Server middleware calls Supabase Auth `getUser(token)` to verify the token and identify the user. It creates a request-specific Supabase client that forwards the same token to Postgres. Policies use `auth.uid()` to limit rows to each user's `user_id`. The service-role key bypasses RLS and is not used for normal inventory requests.

## Inventory API data flow
The UI sends JSON to `/api/v1/products`. Express checks the token and validates product fields before a controller makes a Supabase query. Supabase applies the user's RLS policies. `POST` creates (`201`), `PATCH` updates (`200`), and `DELETE` removes (`204`). Invalid input returns `400`, auth failures return `401`, and missing or inaccessible products return `404`.

## Expiry calculations
Product dates are calendar dates, not moments in time. The client formats today's date in the user's local timezone and compares ISO date strings at UTC midnight to get a stable whole-day difference. Active products from today through two days ahead count as expiring soon; past dates count as expired and are excluded from the expiring-soon group.

## PWA foundation
The web app manifest describes Pantrykeeper's name, icon, colors, and standalone display mode. A service worker runs separately from the page and caches the app shell and built assets so the interface can reopen offline after a successful online visit. The service worker deliberately skips cross-origin Supabase and API requests; authentication and inventory remain network-dependent, so no private product data is stored in the browser cache.

## Web Push subscription flow
The browser asks for notification permission only after a user action, waits for the service worker, then calls `PushManager.subscribe()` with the public VAPID key. The subscription contains a unique endpoint and encryption keys. The client sends it with its Supabase access token; Express verifies that token and stores the subscription under the signed-in user. The VAPID private key stays on the server. The service worker receives push events and displays notifications. The scheduled sender and its use of the deduplication log are implemented separately.

## Scheduled reminder sender
The GitHub Actions workflow runs a Node script independently of your computer. The script uses a server-only Supabase secret key to query active products and subscriptions, then `web-push` encrypts and sends each push using the VAPID key pair. Successful deliveries are recorded by subscription, product, and expiry date, so a daily rerun does not send duplicates. The database unique index is a second guard; the workflow concurrency group prevents overlapping runs. Push providers return 404/410 for expired endpoints, which the sender removes. GitHub cron timing is approximate, and actual delivery depends on the browser/device allowing background notifications.

## Refreshing after an app resumes
Installed apps can be suspended by the browser or operating system. The app listens for page visibility, window focus, and network reconnect events, then refreshes inventory when it resumes. A ref-based in-flight guard lets several resume events trigger at once without sending duplicate requests; ordinary dashboard tab changes do not cause a fetch.
