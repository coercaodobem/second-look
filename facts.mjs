import { createHash } from 'node:crypto';
export const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function endpoints(slug) {
  if (!/^[a-z0-9][a-z0-9-]{0,134}$/.test(slug)) throw Error('Invalid competition identifier');
  const base = 'https://make.fun/api/competitions/' + slug;
  return [base, base + '/requirements'];
}
export async function read(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 12e6) throw Error('Oversize source');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}
const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
function money(x) {
  if (typeof x !== 'string' || !/^\d{1,9}\.\d{2}$/.test(x)) throw Error('Unknown money format');
  return Number(x.replace('.', ''));
}
export function inspect(slug, d, r, now = Date.now()) {
  const sources = endpoints(slug);
  const { competition: c, payout_curve: p, deadlines: t, escrow: e, deliverables: files } = r;
  if (slug !== c.slug || d.slug !== slug) throw Error('Crossed sources');
  if (!Number.isFinite(Date.parse(t.entries_close)) || d.deadline !== t.entries_close)
    throw Error('Deadline mismatch');
  if (!Array.isArray(p.bands) || !p.bands.length || d.prizeBandsNow.length !== p.bands.length)
    throw Error('Missing ranks');
  let total = 0,
    rank = 1;
  for (const [i, b] of p.bands.entries()) {
    const live = d.prizeBandsNow[i];
    if (
      b.from !== rank ||
      !Number.isSafeInteger(b.to) ||
      b.to < rank ||
      b.to > 1e6 ||
      live.from !== rank ||
      live.to !== b.to ||
      live.amountUsd !== b.usd
    )
      throw Error('Rank conflict');
    const value = money(b.usd);
    if (value <= 0 || String(value * 10000) !== b.base_units) throw Error('Unit mismatch');
    total += value * (b.to - rank + 1);
    rank = b.to + 1;
  }
  if (
    !Number.isSafeInteger(total) ||
    total !== money(p.total_usd) ||
    String(total * 10000) !== p.total_base_units ||
    rank - 1 !== d.paidPlaces
  )
    throw Error('Pool mismatch');
  if (
    p.mint !== mint ||
    p.decimals !== 6 ||
    e.mint !== mint ||
    e.cluster !== 'mainnet' ||
    e.decimals !== 6 ||
    e.status !== 'open' ||
    e.funded_base_units !== p.total_base_units ||
    e.total_base_units !== p.total_base_units
  )
    throw Error('Funding unconfirmed');
  const required = files.filter((x) => x.required === true).map((x) => x.name);
  if (
    !['bundle', 'transcripts'].every((k) => files.filter((x) => x.name === k).length === 1) ||
    files.some((x) => typeof x.required !== 'boolean')
  )
    throw Error('Ambiguous privacy terms');
  const flags = [];
  if (Date.parse(d.deadline) <= now || d.acceptingSubmissions !== true || c.status !== 'open')
    flags.push('closed');
  if (d.entryFeeUsd !== null || r.entry_fee !== null) flags.push('fee_review');
  if (['bundle', 'transcripts'].some((k) => required.includes(k))) flags.push('session_required');
  if (required.includes('entry_signature')) flags.push('signature_review');
  if (!flags.length) flags.push('review_rules');
  return {
    slug,
    sources,
    deadline: d.deadline,
    poolUSDC: p.total_usd,
    firstUSDC: p.bands[0].usd,
    lastUSDC: p.bands.at(-1).usd,
    places: d.paidPlaces,
    flags,
  };
}
