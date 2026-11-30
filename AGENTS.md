# Project instructions

## Product and stack
- Build the Food Expiry Tracker for approximately four or five household users.
- The owner is the only admin and creates user accounts; do not add public registration.
- Each account has a separate private inventory. Quantity is stored in grams.
- Keep the agreed stack: React + TypeScript + Vite, Node.js + Express + TypeScript, Supabase Auth/PostgreSQL, Cloudflare Pages, Render, GitHub Actions, Web Push, and PWA.
- Discuss major architectural choices and important dependencies with the user before adopting them.
- Discuss UI design with the user before implementing UI beyond the initial shell.

## Working approach
- Work milestone by milestone; do not begin a new major milestone without user approval.
- Before a feature, briefly explain what is being built and why. Afterward, explain important backend functions and data flow in beginner-friendly terms.
- Handle routine implementation choices independently. Never expose credentials or commit secrets.
- Validate inputs, centralize API errors, and enforce ownership in the backend and with Supabase RLS.
- Do not perform destructive operations without approval.
- Update README.md, PROGRESS.md, and LEARNING.md as the project develops.
