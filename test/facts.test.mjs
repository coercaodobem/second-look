import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, endpoints } from '../facts.mjs';
const slug = 'fixture-event',
  deadline = '2097-01-01T12:00:00Z',
  mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const snapshot = () => {
  const d = {
    slug,
    deadline,
    acceptingSubmissions: true,
    entryFeeUsd: null,
    paidPlaces: 3,
    prizeBandsNow: [
      { from: 1, to: 1, amountUsd: '4.00' },
      { from: 2, to: 3, amountUsd: '1.50' },
    ],
  };
  const r = {
    competition: { slug, status: 'open' },
    entry_fee: null,
    deadlines: { entries_close: deadline },
    escrow: {
      mint,
      decimals: 6,
      status: 'open',
      cluster: 'mainnet',
      funded_base_units: '7000000',
      total_base_units: '7000000',
    },
    deliverables: [
      { name: 'bundle', required: false },
      { name: 'transcripts', required: false },
      { name: 'entry_signature', required: true },
    ],
    payout_curve: {
      mint,
      decimals: 6,
      total_usd: '7.00',
      total_base_units: '7000000',
      bands: [
        { from: 1, to: 1, usd: '4.00', base_units: '4000000' },
        { from: 2, to: 3, usd: '1.50', base_units: '1500000' },
      ],
    },
  };
  return [d, r];
};
const check = (d, r) => inspect(slug, d, r, Date.parse(deadline) - 1);
test('individual award differs from pool', () => {
  const x = check(...snapshot());
  assert.equal(x.firstUSDC, '4.00');
  assert.equal(x.poolUSDC, '7.00');
  assert.equal(x.places, 3);
  assert.deepEqual(x.flags, ['signature_review']);
});
test('exact closing instant', () =>
  assert.equal(inspect(slug, ...snapshot(), Date.parse(deadline)).flags[0], 'closed'));
test('session and fee gates', () => {
  const [d, r] = snapshot();
  r.deliverables[0].required = true;
  assert.equal(check(d, r).flags[0], 'session_required');
  d.entryFeeUsd = '0.50';
  assert.equal(check(d, r).flags[0], 'fee_review');
});
for (const [name, edit] of Object.entries({
  'invalid currency': (d, r) => (r.payout_curve.mint = 'other'),
  'missing funds': (d, r) => (r.escrow.funded_base_units = '0'),
  'different dates': (d) => (d.deadline = '2030-01-01'),
  'false amount': (d) => (d.prizeBandsNow[0].amountUsd = '90.00'),
  'rank overlaps': (d, r) => (r.payout_curve.bands[1].from = 1),
  'missing terms': (d, r) => r.deliverables.shift(),
  'mixed events': (d) => (d.slug = 'other'),
  'wrong decimal': (d, r) => (r.payout_curve.decimals = 4),
  'incomplete total': (d, r) => (r.payout_curve.total_usd = '8.00'),
}))
  test(name, () => {
    const a = snapshot();
    edit(...a);
    assert.throws(() => check(...a));
  });
test('no arbitrary URLs', () => {
  for (const s of ['https://example.org', '../foo', 'x?y', 'a/b'])
    assert.throws(() => endpoints(s));
});
import { brief, decide } from '../reviewer.mjs';
test('reject invented fees', () => {
  const x = check(...snapshot());
  assert.ok(!brief(x).includes('fee_review'));
  assert.deepEqual(decide(x, 'fee_review', 1), {
    decision: 'signature_review',
    modelAgreed: false,
  });
});
test('expiration supersedes cached ranking', () => {
  const x = check(...snapshot());
  assert.equal(decide(x, 'signature_review', Date.parse(deadline)).decision, 'closed');
});
test('format tolerance limited to one bracketed label', () => {
  const x = check(...snapshot());
  assert.ok(decide(x, '[signature_review]', 1).modelAgreed);
  assert.ok(!decide(x, '[signature_review] [closed]', 1).modelAgreed);
  assert.ok(!brief(x).includes('privacy'));
});
import { collect } from '../batch.mjs';
test('an unavailable event cannot block the next one', async () => {
  const done = [];
  const issues = await collect(
    ['bad', '../unsafe', slug, slug],
    (item) => done.push(item.slug),
    async (url) => {
      if (url.includes('/bad')) throw Error('private error content');
      return snapshot()[url.endsWith('/requirements') ? 1 : 0];
    },
  );
  assert.deepEqual(done, [slug]);
  assert.equal(issues.length, 2);
  assert.doesNotMatch(JSON.stringify(issues), /unsafe|private error/);
});
test('storage failure is never silently skipped', async () => {
  await assert.rejects(
    collect(
      [slug],
      () => {
        throw Error('disk');
      },
      async (url) => snapshot()[url.endsWith('/requirements') ? 1 : 0],
    ),
    /disk/,
  );
});
