# Live stream for signed-in users only, and a robots.txt

## What
- site/app/api/live/stream/route.ts: answers 401 unless Clerk's `auth()` has a user, checked before
  the ticker, so a signed-out caller never learns the query rules.
- site/components/terminal/Live.tsx: opens the stream only when Clerk's `useAuth()` says signed in.
  Signed out it is never opened, so nothing retries against the 401; the 2-second /api/live
  polling carries the panels as before.
- site/app/robots.ts: allow everything except /terminal, /api/ and /account.
- docs/decisions.md lines (this change, and the Bot Protection setting); AGENTS.md learned rule.

## Why
- Vercel bill, Nov 27 – Dec 26: Functions $76.65 (Provisioned Memory $50.00), Observability $19.62.
- 6.9M requests in 30 days, almost all automated; production Clerk has one user.
- /api/live/stream: 734 runs in 12 hours, every one held to the 5-minute limit (~61
  function-hours). Any visitor that runs JavaScript opened it, and EventSource reconnects by itself.

## Decisions
- Clerk's client hook over a `signedIn` prop from the two pages: one file instead of three, and no
  new server work per page view. The cost: a signed-in user polls for about a second, until Clerk
  loads, before the stream opens.
- The route check is the real guard (a script can call the URL directly); the client check stops
  honest signed-out browsers from asking at all.

## Checked
- `npx next typegen && npx tsc --noEmit`, `npm run lint`, `npm test` (73 pass).
- `next build && next start` with Clerk development keys and a stand-in relay on localhost:
  signed out, curl gets 401 for a good, a bad and a missing ticker; /robots.txt is served; headless
  Chrome on /terminal and a /m/ page made 20 /api/live requests each in 40 s and none to the stream.
  Signed in (Clerk development user): one stream request, 200, panels read "live · streaming".

## Follow-ups
- Not checked on Vercel: the bill after deploy, and whether a browser leaving cancels the function
  (it did against the local stand-in). Read about Vercel's `supportsCancellation` setting.
- Signed-out crawlers still poll /api/live every 2 s while a page is open, and render pages.
- Done 2026-12-27 (another session, Carson approved): Vercel Bot Protection set to Challenge,
  with an "API bypass" rule for /api/v1/ so scripts with an API key are not challenged. Curl:
  /api/v1/pairs and /api/v1/cost answer 401; /, /terminal and /api/live answer 429 challenge.
- A signed-in tab whose session cookie has lapsed gets one 401, then retries after 30 s.
