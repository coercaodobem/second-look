import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from '../journal.mjs';
import { hash } from '../facts.mjs';
import { decide } from '../reviewer.mjs';
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'second-look-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const inputs = ['a', 'b'].map((x) => 'taskmarket:0x' + x.repeat(64));
const fixture = async (url) => ({
  id: url.split('/').pop(),
  mode: 'bounty',
  chainId: 8453,
  status: 'open',
  expiryTime: '2099-01-01T00:00:00Z',
  taskVisibility: 'public',
  hasAccessPassword: false,
  verifiedBy: [],
  identity: [],
  stakeRequired: false,
  submissionWindowOpen: true,
  claimedBy: null,
  netReward: '1000000',
});
test('resume before first fetch and preserve input order without duplicates', async (t) => {
  const dir = temp(t);
  request(dir, [...inputs, ...inputs]);
  const batch = request(dir, []);
  assert.deepEqual(batch.state.inputs, inputs);
  assert.throws(() => batch.finish(), /Incomplete/);
  await batch.ingest(hash, fixture);
  batch.finish();
  assert.equal(request(dir, []).state.done, true);
});
test('queue accepted an item, process stopped before saving its receipt', async (t) => {
  const dir = temp(t),
    queued = new Set(),
    calls = [];
  const read = (url) => {
    calls.push(url);
    return fixture(url);
  };
  const submit = (f) => {
    queued.add(hash(f));
    return hash(f);
  };
  await assert.rejects(
    request(dir, inputs).ingest((f) => {
      const id = submit(f);
      if (queued.size === 2) throw Error('stop');
      return id;
    }, read),
    /stop/,
  );
  assert.throws(() => request(dir, [inputs[1]]), /Unfinished/);
  const batch = request(dir, []);
  await batch.ingest(submit, read);
  batch.finish();
  assert.equal(queued.size, 2);
  assert.equal(calls.length, 3);
  assert.equal(calls[1], calls[2]);
  assert.deepEqual(
    batch.state.results.map((r) => r.id),
    [...queued],
  );
});
test('refuse corrupted state and missing acknowledgement', async (t) => {
  const dir = temp(t);
  await assert.rejects(
    request(dir, inputs).ingest(() => null, fixture),
    /receipt/,
  );
  const p = join(dir, 'request.json');
  writeFileSync(p, readFileSync(p, 'utf8').replace('false', 'true'));
  assert.throws(() => request(dir, []), /Invalid saved/);
});
test('do not persist raw invalid input or let it suppress a good report', async (t) => {
  const dir = temp(t),
    batch = request(dir, ['https://example.com/private', inputs[0]]);
  await batch.ingest(hash, fixture);
  batch.finish();
  assert.ok(batch.state.results[0].error);
  assert.ok(batch.state.results[1].id);
  assert.ok(!readFileSync(join(dir, 'request.json'), 'utf8').includes('private'));
  assert.deepEqual(request(dir, [inputs[1]]).state.results, []);
});
test('24 controlled decisions across deadlines and model errors', () => {
  const deadline = '2027-01-01T00:00:00Z',
    end = Date.parse(deadline);
  let corrected = 0;
  for (const flag of ['fee_review', 'session_required', 'identity_review', 'payment_review']) {
    for (const offset of [-1, 0])
      for (const answer of [flag, 'closed', 'unsupported']) {
        const result = decide({ deadline, flags: [flag] }, answer, end + offset);
        assert.equal(result.decision, offset < 0 ? flag : 'closed');
        assert.equal(result.modelAgreed, answer === result.decision);
        if (!result.modelAgreed) corrected++;
      }
  }
  assert.equal(corrected, 16);
});
test('abstain when restored conditions are incomplete, even if the model agrees', () => {
  const good = { deadline: '2030-01-01T00:00:00Z', flags: ['review_rules'] };
  for (const delta of [
    { deadline: undefined },
    { deadline: 'bad' },
    { flags: [] },
    { flags: ['eligible'] },
    { flags: ['review_rules', 'unknown'] },
    { flags: null },
  ]) {
    assert.deepEqual(decide({ ...good, ...delta }, 'review_rules', 1), {
      decision: 'unverified',
      modelAgreed: false,
    });
  }
  assert.equal(decide(good, {}, 1).modelAgreed, false);
  assert.equal(decide(good, 'review_rules', NaN).decision, 'unverified');
});
