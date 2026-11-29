# ApplyOS Job River

**$0 live job pool.** Pulls real job postings from free sources (company ATS
boards + job search APIs), saves them into one local database with duplicates
removed, and keeps the pool fresh on a schedule — so an app never runs out of
new postings.

Standalone, no paid APIs, no `npm install` needed (Node ≥ 22 for the SQLite
pool; Node ≥ 18 for the search CLI).

> Part of ApplyOS's "never run out of jobs" discovery. This repo is the river
> engine: **sources → one pool → fresh, ranked jobs**.

## Quick start

```bash
# Search once (no pool)
node index.mjs "software engineer"
node index.mjs "backend engineer" --limit 30

# One full pool pass (all boards + expanded terms, saved to the DB)
npm run pass          # = node src/daemon.mjs --once

# Run forever: hourly refresh + keeps 500+ fresh jobs + HTTP stats API
npm run daemon        # = node src/daemon.mjs   (API on :3115)

# See pool numbers any time
npm run stats
```

## What the pool gives you

| Endpoint | What it does |
|---|---|
| `GET /pool/stats` | fresh count, added today, expired today, per-source yields |
| `GET /pool/fresh?days=7&limit=100` | newest fresh jobs (last 7 days by default) |
| `GET /healthz` | liveness |

Example: `curl localhost:3115/pool/stats`

## How a pass works

Every pass:

1. **Boards** — fetches every **verified** company ATS board (Greenhouse /
   Ashby / Lever public APIs). Only boards that responded with real jobs are in
   `data/verified_slugs.json` — dead slugs never ship.
2. **Terms** — expands one search term into 28 variations (seniority ×
   discipline × remote) and queries the term sources (freehire, jobseek).
3. **Dedupe + persist** — every candidate goes into the SQLite pool
   (`data/pool.db`). Same URL (or same company::title) = refresh `last_seen`,
   no duplicate. Jobs unseen for 14 days become `expired`.
4. **Rank (optional)** — fit-scores the daily batch against a profile
   (`RIVER_PROFILE=profile.json`). Local scoring is the always-on default and
   costs $0. Setting `RERANK_URL` switches to a remote reranker; if that server
   ever fails it logs loudly and falls back to local — never silently unranked.

The daemon repeats this hourly, and refills when fresh jobs drop below a floor
(`RIVER_FLOOR`, default 500).

## Environment variables

| Var | Default | Meaning |
|---|---|---|
| `JOB_POOL_DB` | `data/pool.db` | SQLite pool path |
| `POOL_PORT` | `3115` | stats/fresh HTTP port |
| `RIVER_HOURS` | `1` | hours between passes |
| `RIVER_FLOOR` | `500` | refill when fresh drops below this |
| `RIVER_TERMS` | `28` | expanded query count |
| `FRESH_DAYS` | `7` | default freshness window served by `/pool/fresh` |
| `RIVER_PROFILE` | — | path to `profile.json` (enables fit ranking) |
| `RERANK_URL` | — | optional remote reranker URL (local scoring otherwise) |

## Sources (all $0, keyless)

| Source | What it gives | Notes |
|---|---|---|
| **Greenhouse boards** (46) | live postings per company | `boards-api.greenhouse.io/v1/boards/<slug>/jobs` |
| **Ashby boards** (13) | live postings per company | `api.ashbyhq.com/posting-api/job-board/<slug>` |
| **Lever boards** (4) | live postings per company | `api.lever.co/v0/postings/<slug>` |
| **freehire** | hosted ATS feed | their `q` search param is broken upstream — the adapter filters client-side |
| **jobseek** | keyless MCP search | ~16 results/query cap — term fan-out makes up for it |

Verified slug counts live in `data/verified_slugs.json`. **Adding a board:** drop
a candidate slug into `scripts/probe_slugs.mjs`, run it — it keeps only boards
that actually return jobs — then commit the updated JSON.

> License note: jobseek's curated data is CC BY-NC 4.0 — live search/registry
> only, never mass-republish in a paid product.

## Structure

```
src/boards.mjs          verified ATS board fetchers (greenhouse/ashby/lever)
src/expand.mjs          one term -> 28 variants
src/store.mjs           SQLite pool: dedupe, expiry, stats, fresh queries
src/rerank.mjs          local fit scoring + optional remote reranker client
src/pipeline.mjs        term sources join (+role-fit)
src/daemon.mjs          hourly loop + refill floor + /pool/stats HTTP server
src/sources/            freehire + jobseek adapters
index.mjs               search CLI
scripts/probe_slugs*.mjs live slug verification
data/verified_slugs.json  committed, verified board list
data/pool.db            gitignored, runtime pool
```

## Tests

```bash
npm run smoke   # hits both live term sources, asserts schema
```

Measured baseline (Nov 2026): **~2,650 raw jobs per pass** across 64 verified
boards + 28 expanded term queries, in under a minute.