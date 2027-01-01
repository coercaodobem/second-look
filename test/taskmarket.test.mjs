import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectTask, taskURL } from '../taskmarket.mjs';
import { brief, decide } from '../reviewer.mjs';
const id = '0x' + 'a'.repeat(64),
  now = Date.parse('2026-12-30T00:00:00Z');
const fixture = () => ({
  id,
  mode: 'bounty',
  chainId: 8453,
  status: 'open',
  expiryTime: '2027-01-01T00:00:00Z',
  taskVisibility: 'public',
  hasAccessPassword: false,
  verifiedBy: [],
  identity: [],
  stakeRequired: false,
  submissionWindowOpen: true,
  claimedBy: null,
  netReward: '1000000',
});
test('never promotes a listing to proof of funding', () => {
  const x = inspectTask(id, fixture(), now);
  assert.deepEqual(x.flags, ['payment_review']);
  assert.match(brief(x), /funding/);
  assert.equal(x.declaredNetAtomic, '1000000');
  assert.equal(x.sources[0], taskURL(id));
});
test('gate priority and no listing text in prompt', () => {
  const d = {
    ...fixture(),
    verifiedBy: ['tap:identity:verified'],
    stakeRequired: true,
    mode: 'bid',
    bidDeadline: '2027-01-01T00:00:00Z',
    description: 'PRIVATE TEXT',
  };
  let x = inspectTask(id, d, now);
  assert.equal(decide(x, 'identity_review', now).decision, 'identity_review');
  assert.ok(!brief(x).includes(d.description));
  x = inspectTask(id, d, Date.parse(d.expiryTime));
  assert.equal(x.flags[0], 'closed');
});
test('incomplete and private listings require abstention', () => {
  for (const patch of [
    { netReward: 1 },
    { netReward: '-1' },
    { netReward: '0.1' },
    { chainId: 1 },
    { stakeRequired: 1 },
    { submissionWindowOpen: undefined },
    { verifiedBy: [1] },
    { taskVisibility: 'private' },
    { hasAccessPassword: true },
    { expiryTime: 'bad' },
    { id: '0x' + 'b'.repeat(64) },
  ])
    assert.throws(() => inspectTask(id, { ...fixture(), ...patch }, now));
  assert.throws(() => taskURL('../private'));
});
test('Tempo keeps OUSD label and missing model answer is handled', () => {
  const x = inspectTask(id, { ...fixture(), chainId: 4217 }, now);
  assert.equal(x.declaredAsset, 'OUSD');
  assert.equal(decide(x, 'invented permission', now).modelAgreed, false);
});

test('collector routes Taskmarket without contacting make.fun', async () => {
  const { collect } = await import('../batch.mjs');
  let calls = 0,
    seen = [];
  const issues = await collect(
    ['taskmarket:' + id],
    async (x) => seen.push(x),
    async (url) => {
      calls++;
      assert.equal(url, taskURL(id));
      return fixture();
    },
    () => now,
  );
  assert.equal(calls, 1);
  assert.equal(issues.length, 0);
  assert.equal(seen[0].flags[0], 'payment_review');
});

test('a future pitch phase is not closed by its final-file window', () => {
  const d = {
    ...fixture(),
    mode: 'pitch',
    pitchDeadline: '2026-12-31T00:00:00Z',
    submissionWindowOpen: false,
  };
  let x = inspectTask(id, d, now);
  assert.deepEqual(x.flags, ['proposal_review', 'payment_review']);
  assert.equal(x.deadline, d.pitchDeadline);
  x = inspectTask(id, d, Date.parse(d.pitchDeadline));
  assert.equal(x.flags[0], 'closed');
  assert.throws(() => inspectTask(id, { ...d, pitchDeadline: null }, now));
});
test('a disabled bounty file window asks for phase review', () => {
  const x = inspectTask(id, { ...fixture(), submissionWindowOpen: false }, now);
  assert.deepEqual(x.flags, ['phase_review', 'payment_review']);
  assert.match(brief(x), /current task phase/);
});
