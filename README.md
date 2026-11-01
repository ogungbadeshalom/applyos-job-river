# ApplyOS Job River

**$0 live job aggregation with fit-ranking.** Pulls real postings from keyless
free sources, dedupes to one schema, and ranks the best matches against a
candidate profile using a pretrained cross-encoder reranker. Standalone — no
desktop app, no dependencies (`npm install` not required, Node ≥ 18 enough).

> Part of ApplyOS's "never run out of jobs" discovery. This repo is the **river
> engine** (sources → dedupe → rank); the desktop app consumes sources behind
> the same `JobSource` seam.

## Sources (all $0, keyless)

| Source | What it gives |
|---|---|
| **freehire** | 4.7M+ live postings straight from company ATS career pages (168 ATS, 700k companies), one schema, deduped. `https://freehire.me/api/v1/jobs` |
| **jobseek** | live career-page job search over keyless MCP. `https://jseek.co/mcp` `search_jobs` |

> License: jobseek's curated data is **CC BY-NC 4.0** — live search / registry
> only, never mass-republish in a paid product. freehire is MIT (verify third-party
> ATS feed terms for commercial use).

## Quick start

```bash
node index.mjs "software engineer"            # search, unranked
cp profile.example.json profile.json          # then re-run to enable fit-ranking
node index.mjs "backend engineer" --limit 30
node index.mjs "ml engineer" --remote --limit 20
node index.mjs "devops" --profile ~/profile.json --json
```

- Profile (enables ranking): `profile.json` (see `profile.example.json`, matches
  the reranker's exact schema). Reranker URL via `RERANK_URL` env
  (default: the deployed service at `167.233.41.251:3110`).
- The `--no-rank` flag skips the reranker (works with no profile).

## How it works

```
freehire ─╮
jobseek ──┼→ join + dedupe (stable URL key) → role-fit → rank (cross-encoder) → top N
```

- Every source is independent — one dead source never kills the run (per-source
  yield reported).
- The reranker (`People2JobRanker`, open-source, 6M graded pairs) reads the
  profile and each job *together* and returns a **relative** fit score (positive =
  match, negative = mismatch). Ordered descending.

## Tests

```bash
npm run smoke   # hits both live sources + reranker, asserts schema validity
```

## Structure

```
src/sources/freehire.mjs   keyless hosted-API adapter
src/sources/jobseek.mjs    keyless MCP adapter
src/pipeline.mjs           join → dedupe → role-fit → rank
src/rank.mjs               reranker client (configurable RERANK_URL)
index.mjs                  CLI
profile.example.json       candidate profile (reranker schema)
test/smoke.mjs             live self-check
```