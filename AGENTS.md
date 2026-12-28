# AGENTS.md — Manta

Manta (repo/package `manta-markets`) is an analytics terminal for prediction markets (Kalshi, Polymarket): screener, contract pages, cross-venue compare, fair values, cost to trade, history/replay, accuracy stats; a Kalshi market maker comes last. Product spec: docs/product.md. Dated decisions and measured facts: docs/decisions.md. It replaces the retired Series project: no private-company exchange, custom matching engine, perps, margin or guest trading.

**Every step ends in something that runs and can be shown.** Live site: https://mantamarkets.com.

Build order (steps 0–13), fee formulas and infra (VM, Postgres, Storage Box, Vercel): docs/agent-reference.md. Real infra values (VM IP, Storage Box user, Vercel team) are in `infra.local.md` at the repo root: gitignored, copied into worktrees by `.worktreeinclude`; ask Carson if it is missing.

## Stack

- **recorder/** Go 1.27: records raw venue messages (Kalshi, Deribit, Coinbase, Kraken, Polymarket, Binance) to hourly gzip JSONL files.
- **pricing/** Python 3.13 + uv: fair values and analytics, writes Postgres (`manta-fair`, `manta-snap`, `manta-quality`, `manta-contracts`).
- **backtest/** Python 3.13 + uv + NautilusTrader `==2.0.0rc9` (exact pin, release candidate): recordings → Nautilus Parquet catalog.
- **site/** Next.js 16 + React 19 + TypeScript (npm), Clerk sign-in, `postgres` client, deployed on Vercel. Next 16 differs from training data: read `site/AGENTS.md` and `node_modules/next/dist/docs/` before writing site code.
- **db/schema.sql** Postgres 17 on the VM behind PgBouncer (moved off Supabase 2026-11-27; infra/deploy/db/setup.md), schema `manta`. **infra/deploy/** VM scripts and systemd units.

## Commands

Site (run in `site/`):
- Install: `npm ci` · Dev: `npm run dev` · Build: `npm run build`
- Typecheck: `npx next typegen && npx tsc --noEmit` (no script in package.json; typegen writes the `PageProps`/`LayoutProps` types into .next/) · Lint: `npm run lint` · Test: `npm test` (`node --test lib/*.test.ts`)

Python (run in `pricing/` or `backtest/`, same as CI):
- `uv sync --locked` · `uv run ruff format --check .` · `uv run ruff check .` · `uv run pytest -q`

Go (run in `recorder/`, same as CI):
- `gofmt -l .` (must print nothing) · `go vet ./...` · `go test ./...`

CI (.github/workflows/ci.yml) runs the recorder, pricing and site checks (site: no secrets, Node 24).

## Layout

```
recorder/cmd/          binaries: recorder, status, rawcat, normalize, contracts, replay, replayserve, eventresponse, news
recorder/internal/     tap (venue clients), rawlog, book, contracts, crossvenue, normalize, replay, md, fixed
pricing/src/manta_pricing/   fair-value model and analytics; tests in pricing/tests/
backtest/src/manta_backtest/ catalog, check, fairseries, queue (market-maker measurements), predict
site/app/              one folder per page (screener, c/[ticker], contract/[venue]/[id], compare, liquidity, distributions, replay, stats, quality, tracker, account, privacy)
site/components/       charts and forms
site/lib/              queries and pure analytics; tests are lib/*.test.ts next to the code
db/                    schema.sql, one-off SQL
infra/deploy/          deploy.sh (VM), systemd units, nightly archive
docs/                  product.md, milestone plans, decisions.md
```

## Conventions seen in the code

- Simple, readable code over clever code. Every part should be easy to explain.
- Comments explain the *why* in plain English, often with the measurement and date behind a choice (see `site/lib/db.ts`). Every finance/math term is defined the first time it is used.
- Formulas get tests with known inputs and hand-checked outputs (`site/lib/cost.test.ts`, `pricing/tests/`).
- Site: `@/*` path alias, strict TypeScript, pages read the DB only at request time (never during `next build`), through the read-only `manta_site` login and the VM's PgBouncer (6432, TLS with the pinned certificate `DATABASE_CA`).
- Python: ruff, line length 100, rules E F I B UP SIM. Go: gofmt.
- New decisions get a dated line in docs/decisions.md: decision — what was found/measured.

## How to work with Carson

- Plain language; define jargon. Small steps, one at a time; don't build ahead.
- Take a position: recommend one option and say why.
- No scope creep: anything not in docs/product.md's build order is proposed and waits.
- Say what you verified and what you didn't. Never call something working unless you ran it.
- Before writing new code, look for something reusable in the repo; ask before deleting or rewriting it.

## Hard rules (money, safety, data)

- **Paper trading only**: backtests, Nautilus sandbox, Kalshi demo. No live-money order path unless Carson raises it himself (then: explicit go-ahead, off-by-default flag, $200 hard cap with kill switch).
- **Kalshi only for orders.** Deribit, Polymarket, Binance and all other sources are read-only.
- **No sports markets, ever**. Only crypto, economics and financial contracts, each on an explicit allow-list checked against the venue category; labels alone aren't enough (Kalshi files a "Football Fun" series under Crypto). Not even for testing.
- **Secrets** stay in `.env`, `site/.env*.local`, `/etc/manta/env` and Vercel settings. Never commit or log them.
- **Personal data** (waitlist/account emails): row-level security, covered by the privacy policy, deletable, never logged or committed.
- **NautilusTrader** (LGPL-3.0): import it, never copy its source; credit it in the README. Report adapter bugs to Carson for upstream, work around them in our code.
- Data terms: showing venue data, derived analytics and an API of derived analytics is allowed; no bulk redistribution of raw venue data.
- Facts about venues (tickers, settlement, fees, schedules) are in docs/decisions.md; check against the live API before relying on a new one. Read prices from order books, not Kalshi's market list (it lags ~1 minute). Fees come from each series' `fee_type`/`fee_multiplier` (Kalshi) and `feeSchedule` (Polymarket).

## Definition of done

- Recorder has run for at least four weeks with gaps logged, and the data-quality page shows it.
- Every tool in docs/product.md is live on the public site, each with its method explained in plain English.
- Fair values are tested and labelled by method; accuracy statistics are published with honest sample sizes.
- Sign-up is live: accounts with watchlists, alerts and API keys (the waitlist was retired 2026-11-26), after the data-terms checks.
- The market maker's backtest report shows the profit-and-loss breakdown (paper trading dropped 2026-11-27: the backtest showed it loses, and demo fills cannot change that).
- README explains the project in plain English, credits NautilusTrader, states what worked and what did not, and includes the real numbers, including unflattering ones.

## Never (without asking Carson first)

- Edit `.env` files (`.env`, `site/.env.local`, `site/.env.production.local`, `/etc/manta/env`).
- Write or run database migrations (changes to `db/schema.sql`, any DDL against the database).
- Add, remove or upgrade dependencies (package.json, pyproject.toml, go.mod).
- Deploy: `vercel`, `infra/deploy/*.sh`, `git push`, restarting VM services.
- Commit to `main`, force-push, or `rm -rf`.

## Learned rules

- Site (Next 16, Cache Components): a client component that calls `usePathname()` or `useSearchParams()` must sit inside `<Suspense>`, or every page errors with "URL data outside of <Suspense>" (components/NavLinks.tsx).
- Site: the CSS minifier shortens hex colours (`#00ff77` → `#0f7`), so code reading CSS tokens with getComputedStyle must accept 3-digit hex (components/CandleChart.tsx `alpha`).
- Site (Next 16 PPR + Clerk 7.9): loading `@clerk/nextjs`'s client code renames Clerk's provider (`displayName`); if the build's prerender and a request see different names, React discards the server HTML on every page (error #419, `$RX` in the HTML). components/ClerkFirst.tsx loads it first in app/layout.tsx; keep it. Check with `next build && next start`: the dev server never shows this.
- Measure live-path CPU by streaming records (`gzip -dc FILE | …`, or `rawlog.Stream` in Go), not `rawlog.ReadFile`: it holds the whole compressed hour in memory and garbage collection then inflates the cost (relay: 4m15s vs 3m17s an hour).
- infra/deploy/*.sh share /opt/manta/bin: a deploy script must keep the binaries it did not build (deploy.sh once swapped the folder for its own three, which would have dropped replay, replayserve and contracts).
- State kept per Kalshi market in a long-running process must be dropped when the market closes (the next `subscribe` record omits it, `normalize.Subscribed`): short-dated markets roll all day (relay held 20,416 markets after 15 h, 5,700 open).
- Positioning (Carson, 2026-11-15, repeated 2026-11-23): Manta is a tools / trading-terminal product. Copy, headlines and page order lead with the tools (screener, books, compare, cost, distributions, replay, alerts); fair value is one tool among them, never the pitch.
- Site: `PageProps` and `LayoutProps` are global types that Next generates into `.next/types`; in a fresh worktree (no `.next/`) `tsc --noEmit` fails with "Cannot find name 'PageProps'" until `npx next typegen` runs.
- Site: a lib file with node tests (`npm test`) must not import `next/cache` or `./db`: node cannot resolve `next/cache` as ESM, and db.ts throws without DATABASE_URL. Use a bare `"use cache"` (default profile) or keep the Next-only code in another file (lib/events-response.ts, lib/replayserve.ts).
- Infra details (IPs, hostnames, account usernames) go in gitignored local files (`infra.local.md`), never in tracked docs; tracked files use placeholders such as `<vm-ip>`. The repo is meant to be public.
- Database DDL: the database is reachable from outside only as the three site logins (PgBouncer); the admin and the jobs' `manta_job` connect on the VM only. Approved migrations run there (`sudo -u postgres psql -d manta`, or `manta-snap --init` as manta_job, which applies the whole of db/schema.sql on every deploy-snap.sh). After changing a site login's password, refresh PgBouncer's userlist.txt (infra/deploy/db/setup.md) or that login is refused.
- API routes (site/app/api/v1): call `authorize()` before validating the query, so a caller without a valid key always gets 401, never a 400 that reveals the query rules (/cost did it the other way round until 2026-11-23).
- Kalshi trades and the book changes they cause arrive in either order (book first for 58% of KXBTCD trades): anything that combines them (queue position, fills) matches each trade to its size drop within a window, never by arrival order (backtest/src/manta_backtest/queue.py).
- Backtests (NautilusTrader 2.0.0rc9): the risk engine refuses orders over its rate limit (OrderDenied RATE_LIMIT_EXCEEDED, never reaching the simulated exchange); a strategy must handle `on_order_denied`, and a measuring probe that sends many orders at once must bypass it (`RiskEngineConfig(bypass=True)`), or denied orders look like unfilled ones (backtest/src/manta_backtest/strategy.py).
- NautilusTrader Strategy subclasses can't set `self.log` (it is Nautilus's read-only logger: "attribute 'log' … is not writable"); give your own logger another name (backtest/src/manta_backtest/paper.py `self.jlog`).
- Site CSS: `.panel` has `overflow: hidden`, which stops `position: sticky` inside it (table headings stay put); a sticky child needs that panel set to `overflow: visible`.
- Kalshi's website answers 429 to curl and fetch tools; check a kalshi.com URL in a real browser (its API at api.elections.kalshi.com is fine).
- Site CSS: globals.css is one flat file shared by every page and merged often. Parallel worktrees all append to its end, so merges conflict there: after resolving, count `{` against `}` (comments stripped) before committing; deleting the conflict markers alone once left a phone `@media` block open and every later rule applied on phones only (2026-11-25). Grep a class name before using it.
- Site CSS: a terminal panel outside the terminal's grid (the Market page) needs `.t-body { flex: none }`: the terminal's `flex: 1` gives the body a zero flex-basis, which overrides a set `height` and drew the chart at 0 px (globals.css `.mkt .t-body`).
- Vercel previews need their own settings (Preview environment): without Clerk's keys every page answers "Internal Server Error" (middleware throws). Previews use Clerk's development keys; the production keys work only on mantamarkets.com. Check a protected preview with `vercel curl <path> --deployment <url>` from a linked folder.
- Go: an RSS date with a US zone abbreviation (BEA's "08:30:00 EST") parses as UTC+0 unless read with `time.ParseInLocation(…, America/New_York)`: Go gives an abbreviation it doesn't know for the location a zero offset (recorder/internal/news `parseRSSDate`).
- infra: a systemd unit with `ReadWritePaths=DIR` fails to start (status 226/NAMESPACE) if DIR is missing, so cleanups must never delete it: replay.sh's empty-folder sweep skips `$OUT/news` for manta-news.service.
- Site (Vercel): `"use cache"` is in-memory and rarely survives to the next request on serverless, so never rely on it to make slow work (paced API lookups, whole-index reads) cheap; narrow the work instead (/replay took ~24 s on every request until 2026-11-27, lib/replay.ts `getPastEvents`).
- Vercel: `vercel link` writes a `.env.local` (a login token) into the folder it runs in, and branch-scoped Preview variables (`vercel env add NAME preview BRANCH`) are refused until the branch is on GitHub (branch_not_found).
- Site: `next dev` writes route types into `.next/dev/types`, and `tsc` reads them; after a page becomes a route handler (or is deleted) they go stale ("Cannot find module …/page.js", `__InvalidParamMatchingKeys`). Move `.next/dev` aside, then `npx next typegen && npx tsc --noEmit` passes.
- Site: a Kalshi contract's book empties in its last minutes, so "the most-traded contract" picked for a book or cost display must close more than an hour out: a 15-minute Bitcoin market led by dollars at 10:45 ET on 2026-11-28 and the home page's preview showed "No book yet" (app/(site)/page.tsx `topKalshi`).
- Emails (pricing/src/manta_pricing/mail.py): the Gmail and Outlook apps ignore an email's own dark-mode styles and recolour every fill and text colour themselves, so a mint fill with words on it turns muddy (Carson's inbox, 2026-11-28). Keep the base black on white, put mint only where no text sits on it, and judge dark mode in a real inbox: a Chrome screenshot on a dark-mode Mac shows the `prefers-color-scheme` version only.
- Site CSS: `button[type="submit"]` carries the site's mint button style and outranks one class (`.link-button`), so a quiet submit button in a table row needs a two-class rule (`.acct .acct-del`); without it every Remove/Delete on /account drew as a 48 px mint block (until 2026-11-28).
- Accounts, testing locally: sign in with a Clerk development user (`…+clerk_test@example.com`, code 424242, no email sent). Clerk's bot check refuses a scripted sign-up from headless Chrome, so create the user and a one-time sign-in token through the development instance's API (`sk_test_` key), then `signIn.create({ strategy: "ticket" })`. Such a user can't reach met / ended / fired states in the real database: the site login can't write them, and the VM's alert job deletes the rows of any user production Clerk doesn't know (pricing alerts.py `forget`); use local fixture rows for those states and never commit them.
- Site: `next build` reads `.env.production.local`, whose production Clerk keys refuse localhost ("Production Keys are only allowed for domain"); to open signed-in pages on `next build && next start`, pass the development `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in the environment of both commands.
- Kalshi's public API answers 429 past ~12 requests a second from one address, with no Retry-After, and Vercel's addresses are shared: venue reads from the site retry a 429 after a second (site/lib/venues.ts `get`), or a Market page loses its price chart about 3 loads in 8 (2026-12-08).
- Site: anything that spends money per page view (the Market brief's Claude call) goes behind sign-in, because crawlers view pages too (Market views went from ~20 to ~1,300 a day on 2026-12-06) and neither `"use cache"` nor a per-instance cap bounds the bill on Vercel (components/terminal/Panels.tsx `BriefPanel`).
- Site (Vercel): a response that stays open (Server-Sent Events) is billed for as long as it is held, up to the 5-minute limit, and crawlers that run JavaScript open whatever a page opens on load. Anything long-lived goes behind sign-in on both sides: the route answers 401 and the client never opens it (2026-12-27: 734 streams in 12 h, all 5 minutes, ~61 function-hours; app/api/live/stream/route.ts, components/terminal/Live.tsx).
