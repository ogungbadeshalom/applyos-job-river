const candidates = {
  greenhouse: `doordash canva zapier atlassian digitalocean consensys circle lattice mural postman clickup grammarly retool framer shortio workos teleport sourcegraph uber grafana dbt-labs dbtlabs airbyte databricks confluent redpanda honeycomb pagerduty qonto pleo revolut deliveroo glovo turo anchorage affinidi block rain intellum dayforce (no) reap`.split(/\s+/).filter(Boolean),
  ashby: `notion deel runway speakeasy candid midday chainsafe helper n hostfully quillbots hasura supabase cruisecore (no) signfic (no)`.split(/\s+/).filter((s) => !/[()]/.test(s)),
  lever: `affirm etsy dropbox quora clearbit chime (no) asana (no) nodevers (no) semrush (no) guidde (no) crossbeam (no)`.split(/\s+/).filter((s) => !/[()]/.test(s)),
};
async function probe(slug, kind) {
  const u = {
    greenhouse: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=false`,
    ashby: `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
    lever: `https://api.lever.co/v0/postings/${slug}?mode=json`,
  }[kind];
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    const res = await fetch(u, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    clearTimeout(t);
    if (res.status !== 200) return false;
    const js = await res.json().catch(() => null);
    let n = 0;
    if (kind === 'greenhouse') n = js?.jobs?.length || 0;
    if (kind === 'ashby') n = js?.jobs?.length || 0;
    if (kind === 'lever') n = Array.isArray(js) ? js.length : 0;
    return n > 0 ? { n } : false;
  } catch { return false; }
}
const out = JSON.parse((await import('node:fs')).readFileSync('/tmp/verified_slugs.json', 'utf8'));
for (const kind of Object.keys(candidates)) {
  const res = await Promise.all(candidates[kind].map(async (s) => [s, await probe(s, kind)]));
  out[kind] = out[kind] || [];
  for (const [s, r] of res) if (r) out[kind].push(s);
  console.log(`${kind} +${res.filter(([, r]) => r).length} -> ${[...out[kind]]}`);
}
(await import('node:fs')).writeFileSync('/tmp/verified_slugs.json', JSON.stringify(out, null, 1));
console.log('TOTAL:', Object.values(out).reduce((a, b) => a + b.length, 0));