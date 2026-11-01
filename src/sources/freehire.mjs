// freehire source adapter — keyless hosted API, 4.7M+ live postings.
// GET https://freehire.me/api/v1/jobs?limit=&page=&q= -> { data: [ ... ] }
// Pure: fetch + normalise. No state.

const ENDPOINT = 'https://freehire.me/api/v1/jobs';
const PAGE_SIZE = 50;

function stripTracking(raw) {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
      u.searchParams.delete(k);
    }
    return u.toString();
  } catch {
    return raw;
  }
}

// Map freehire's ATS label onto board names so per-board caps still apply.
export function normalizeBoard(source) {
  const s = (source || '').toLowerCase();
  if (s.includes('greenhouse')) return 'greenhouse';
  if (s.includes('lever')) return 'lever';
  if (s.includes('ashby')) return 'ashby';
  if (s.includes('workable')) return 'workable';
  return s || 'freehire';
}

async function fetchPage(params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${ENDPOINT}?${qs}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`freehire HTTP ${res.status}`);
  const js = await res.json();
  return js?.data ?? [];
}

function toCandidate(p) {
  const url = stripTracking(p.url);
  const c = {
    job_url: url,
    site: 'freehire',
    board: normalizeBoard(p.source),
    title: p.title || 'Untitled role',
    company: p.company || p.company_slug || '',
  };
  if (p.location) c.location = p.location;
  if (p.description) c.description = p.description;
  if (p.posted_at) c.posted_at = p.posted_at;
  return c;
}

/** Pull a paginated batch for a term (submitter calls role-fit filtering). */
export async function fetchFreehire({ term, limit = 50 } = {}) {
  const max = Math.min(limit || 50, 200);
  const out = [];
  for (let page = 1; out.length < max; page++) {
    const want = Math.min(PAGE_SIZE, max - out.length);
    let from;
    try {
      from = await fetchPage({ limit: String(want), page: String(page), q: term ?? '' });
    } catch (e) {
      if (out.length) break; // partial is fine
      throw e;
    }
    if (!from.length) break;
    out.push(...from.map(toCandidate));
    if (from.length < want) break;
  }
  return out.slice(0, max);
}

export const freehireSource = {
  name: 'freehire',
  listJobs: fetchFreehire,
};