#!/usr/bin/env node
// Job River auto-refill daemon (Actify-style continuous ingest, $0).
//
//   node refill.mjs --once --term "software engineer"   # pull new once
//   node refill.mjs --interval 900 --terms "swe,backend,ml"  # loop every 15m
//   node refill.mjs --interval 1800                       # default terms
//
// Keeps a persistent seen-set (seen.json, gitignored) so each pass ONLY emits
// genuinely NEW postings (dedupe across runs, not just within one) — the same
// guarantee as an owned index, without owning the index.
//
// Witnesses-style log per pass: fresh vs total, so you can watch it fill over
// time. Persist output optionally to --out (JSONL) for queue ingestion.

import { runRiver, DEFAULT_SOURCES } from './src/pipeline.mjs';
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';

const argv = process.argv.slice(2);
function opt(n) { const i = argv.findIndex((a) => a === n); return i >= 0 ? (argv[i + 1] ?? '') : null; }
function has(n) { return argv.includes(n); }

const SEEN = opt('--seen') || 'seen.json';
const OUT = opt('--out') || null;          // optional JSONL sink
const INTERVAL = Number(opt('--interval') || '0'); // seconds; 0 = once
const TERMS = (opt('--terms') || 'software engineer,backend engineer,frontend engineer,fullstack engineer,ml engineer,devops engineer').split(',').map((s) => s.trim()).filter(Boolean);
const LIMIT = Number(opt('--limit') || '30');
const once = has('--once') || INTERVAL <= 0;

function loadSeen() {
  if (!existsSync(SEEN)) return new Set();
  try { return new Set(JSON.parse(readFileSync(SEEN, 'utf8'))); } catch { return new Set(); }
}
function saveSeen(s) { writeFileSync(SEEN, JSON.stringify([...s])); }

const profilePath = opt('--profile') || (existsSync('profile.json') ? 'profile.json' : null);
let profile = null;
if (profilePath) { try { profile = JSON.parse(readFileSync(profilePath, 'utf8')); } catch {} }

async function refillPass(seen) {
  let fresh = 0, total = 0;
  for (const term of TERMS) {
    const { top, counts } = await runRiver({ term, limit: LIMIT, profile });
    let termFresh = 0;
    for (const j of top) {
      if (seen.has(j.job_url)) continue;
      seen.add(j.job_url);
      termFresh++;
      const line = JSON.stringify({ ts: new Date().toISOString(), term, ...j });
      if (OUT) appendFileSync(OUT, line + '\n');
      console.log(`  + ${term} :: ${j.title} — ${j.company} @ ${j.location || '?'} [${j.site}]`);
    }
    fresh += termFresh;
    total += top.length;
    console.log(`  ${term}: ${termFresh} new / ${top.length} total (running seen=${seen.size})`);
  }
  return { fresh, total };
}

const seen = loadSeen();
console.log(`Job River refill — seen=${seen.size} terms=${TERMS.length} limit=${LIMIT} rank=${profile ? 'on' : 'off'} mode=${once ? 'once' : 'loop/' + INTERVAL + 's'}`);

if (once) {
  const { fresh, total } = await refillPass(seen);
  saveSeen(seen);
  console.log(`[pass] ${fresh} NEW (${total} scanned). seen total=${seen.size}`);
  process.exit(0);
}

// daemon loop
while (true) {
  const t = `${new Date().toISOString().slice(11, 19)}`;
  console.log(`\n[${t}] refill pass...`);
  let fresh = 0;
  try {
    ({ fresh } = await refillPass(seen));
    saveSeen(seen);
  } catch (e) {
    console.error(`[${t}] pass failed (will continue): ${e?.message || e}`);
  }
  console.log(`[${t}] ${fresh} NEW in this pass. seen total=${seen.size}`);
  await new Promise((r) => setTimeout(r, INTERVAL * 1000));
}