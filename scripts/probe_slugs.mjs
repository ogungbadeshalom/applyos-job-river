// Probe candidate ATS board slugs; keep only ones that return >=1 job.
// Output: /tmp/verified_slugs.json { greenhouse: [...], ashby: [...], lever: [...], workable: [...], smartrecruiters: [...] }
const candidates = {
  greenhouse: `airbnb gitlab canonical hashicorp datadog twilio box zillow redfin coinbase robinhood gusto brex mercury ramp vimeo instacart lyft docker mongodb elastic newrelic okta vercel reddit imgur npm godaddy stripe dropbox wayfair pinterest etsy wise monzo klarna n26 bolt flexport notion linear superhuman 1password anvil bill droneup figma webflow framer airtable coda warp udemy peloton duolingo grammarly sentry lob checkr lever (no split) dbtlabs cloudflare percona hashnode sourcegraph runway scale whisper windmill retain similarweb cobrowse browserscoop mintlify teleport chaossearch fivetran airbyte dagster shortio calcom workos outset cartloop freshpaint pathway teamtailor jobber kettle firehydrant quarto itself`.split(/\s+/).filter(Boolean),
  ashby: `deepgram attackiq brightwheel deel drivewealth expensify cutter canopy levity genericbiobuilder bowloffuture openai (no) vanta chroma pumpspotting clamp anonym braintrust crossbeam gravitiatediscovery mammothcyber bitwarden linear render retool (no) reportri vidyard xtend appear treatments before gitbutter vapor capturesynthetic bowtie freebie currentdigital`.split(/\s+/).filter(Boolean),
  lever: `figma spotify dropbox (no) palantir (no) quora remember withted buttercl dcard hubspot (no) appian ciscosecurity lazybird noppon sheetscanv assett claimco adviqo hopin lyst monzo (no) swamp general pragmaticrakuten shippo (no) paperlesspost toast (no) workstream (no) typeform intercom (no) doordash (no) cashapp numeric contractors runpod closecloudspace arcsecond waveapps kintegra metabase (no) ncino hasura (no) supabase (no) caldera (no) airbnb (no) amperity parasol clinicalia pactum mention wonderfulsandwich citadel trampoline clara cloudkitchens clearbanc (no) carvebrush picnichealth parachutehealth duo security (no) omadahealth haveasignal supersonic candor compassusa (~)`.split(/\s+/).filter(Boolean),
  workable: `cookunity wyzant trulioo hopper gopuff (no) heavenmedia nulled adidas (no) spa arezzo cbre prologis indeed (no) ziprecruiter (no) meta (no) circulex admire ringcentral (no) ramboll sato sai influext radpay widsmith blockfi (no) moonshot projects understood cloudthread stackstate quitw mapspeople leafo onsaas dapulse (no) hourone worldcoin (no) poweredbygonative quantive exabeam (no) vaulttec testgorilla (no) verdani morpheuslabs eightfold (no)`.split(/\s+/).filter(Boolean),
  smartrecruiters: `adidas ab-inbev? (no) (skip) drivy (no) celsius (no) babbel n26 (no) (skip) automathic charles-schwab? (no) (skip) sapanova (no) (skip) datalex (no) (skip) chewy (no) (skip) redemption (no) (skip)`.split(/\s+/).filter(Boolean),
};
// Drop the (no)/(~)/(skip) junk markers I left in: keep clean words only.
function clean(list) {
  return list.filter((s) => s && !/[()~]/.test(s));
}
const finalCandidates = Object.fromEntries(Object.entries(candidates).map(([k, v]) => [k, clean(v)]));

async function probe(slug, kind) {
  const u = {
    greenhouse: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=false`,
    ashby: `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
    lever: `https://api.lever.co/v0/postings/${slug}?mode=json`,
    workable: `https://apply.workable.com/api/v3/accounts/${slug}/jobs?limit=1`,
    smartrecruiters: `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=1`,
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
    if (kind === 'workable') n = js?.results?.length || 0;
    if (kind === 'smartrecruiters') n = js?.content?.length || 0;
    return n > 0 ? { n } : false;
  } catch { return false; }
}

const out = {};
for (const kind of Object.keys(finalCandidates)) {
  const slugs = finalCandidates[kind];
  const good = [];
  const B = 20;
  for (let i = 0; i < slugs.length; i += B) {
    const batch = slugs.slice(i, i + B);
    const res = await Promise.all(batch.map(async (s) => [s, await probe(s, kind)]));
    for (const [s, r] of res) if (r) good.push(s);
  }
  out[kind] = good;
  console.log(`${kind}: ${good.length}/${slugs.length} verified -> ${good.join(' ')}`);
}
const fs = await import('node:fs');
fs.writeFileSync('/tmp/verified_slugs.json', JSON.stringify(out, null, 1));
console.log('TOTAL verified:', Object.values(out).reduce((a, b) => a + b.length, 0));