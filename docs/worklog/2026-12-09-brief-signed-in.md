# Market brief for signed-in users only

## What
- components/terminal/Panels.tsx `BriefPanel`: checks Clerk's `auth()` first; signed out, it shows
  "Sign in to read an AI summary of this market" (a link to /account) and never calls `getBrief`.
- components/ContractSections.tsx `MarketBrief`: returns nothing when signed out, before `getBrief`.
- lib/brief-api.ts: the cost comment now says the sign-in gate is the real guard.
- AGENTS.md learned rule; docs/decisions.md line.

## Why
- The brief is a paid Claude Haiku call. Vercel logs (7 days to 2026-12-09) show Market page
  requests jumping from ~20 a day to ~900–1,400 a day on 2026-12-06 with no code change, 130
  distinct markets since 12-08, mostly region iad1: crawlers.
- Every Market (/m/...) and /terminal view renders the brief. Its `"use cache"` rarely survives on
  Vercel, and MAX_CALLS_PER_DAY counts per server instance, so neither bounded the spend.

## Decisions
- Sign-in gate (Carson's choice) over a shared cap in Postgres or blocking crawlers: crawlers
  don't sign in, and the gate needs no new storage. Same signed-out pattern as `AlertsPanel`.
- Kept the cache and the per-instance cap: they still save calls for signed-in users.

## Checked
- `npx next typegen && npx tsc --noEmit`, `npm run lint`, `npm test` (73 pass).
- `next build && next start` with Clerk dev keys and ANTHROPIC_API_KEY set, a fetch spy preloaded:
  signed-out /, /m/kalshi/KXFEDDECISION-27JAN and /terminal made 20 venue fetches, 0 Anthropic calls;
  the Market page shows the sign-in prompt.

## Follow-ups
- Not checked: a signed-in user still sees the brief (needs a Clerk dev sign-in).
- `MarketBrief` has no caller anywhere in site/ (grep); delete it if Carson agrees.
- Crawlers still cost venue API calls and Vercel time on Market pages; robots.txt or rate limits
  are a separate decision.
