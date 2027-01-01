import { drain } from './work.mjs';
import { request, atomic } from './journal.mjs';
import { brief, decide } from './reviewer.mjs';
import { mkdirSync } from 'node:fs';
import {
  createOmega,
  createProviderFromModel,
  FileDurableRunStore,
  DurableRunController,
} from '@future-agi/omega-core';
import { hash } from './facts.mjs';
process.umask(0o077);
const model = 'ollama:llama3.2:3b';
const app = createOmega({ providers: [createProviderFromModel(model)] });
const dir = '.secondlook';
mkdirSync(dir, { recursive: true });
const store = new FileDurableRunStore(dir + '/runs.json');
const ctl = new DurableRunController({ runtime: app.runtime, store, maxRunDurationMs: 120000 });
const agent = {
  id: 'evidence-review',
  name: 'Contest reviewer',
  model,
  tools: [],
  instructions:
    'You review contest eligibility. Answer with a single exact code from the supplied list. Do not include punctuation, markdown or explanations.',
};
const batch = request(dir, process.argv.slice(2));
const { state } = batch;
console.log(
  'Saved request:',
  state.inputs.length,
  'inputs,',
  state.results.length,
  'already checked',
);
let notice;
await batch.ingest(
  async (facts) => {
    const { slug } = facts;
    const id = hash([model, agent.instructions, brief(facts), facts]);
    const row = await ctl.submitIfAbsent(
      agent,
      { input: brief(facts) },
      (rows) => rows.some((x) => x.metadata?.id === id),
      { metadata: { id, facts } },
    );
    notice = [slug, row ? 'queued' : 'reused', id.slice(0, 10)];
    return id;
  },
  undefined,
  () => {
    if (notice) console.log(...notice);
    notice = null;
  },
);
const ids = new Set(state.results.filter((x) => x.id).map((x) => x.id));
const errors = state.results.filter((x) => x.error).map((x) => x.error);
for (const { label, reason } of errors) {
  console.error(label, 'unverified:', reason);
  process.exitCode = 2;
}
await drain(ctl, (id) => console.log('running', id));
const pending = new Set(ids);
const reports = [];
for (const row of await store.list()) {
  if (!ids.has(row.metadata?.id)) continue;
  const { id, facts } = row.metadata;
  if (row.status !== 'succeeded') {
    console.log(row.status, row.error?.slice(0, 140));
    process.exitCode = 1;
    continue;
  }
  const pick = row.output?.content?.trim();
  const verdict = decide(facts, pick);
  if (verdict.decision === 'unverified') {
    errors.push({
      label: 'saved review',
      reason: 'Invalid saved conditions. Refresh source data.',
    });
    pending.delete(id);
    if (!process.exitCode) process.exitCode = 2;
    continue;
  }
  const report = {
    recovered: row.checkpoints.some((c) => c.status === 'queued'),
    ...facts,
    ...verdict,
    sourceHash: hash(facts),
    run: row.id,
    checkedAt: row.createdAt,
  };
  const file = dir + '/' + id + '.json';
  atomic(file, report);
  pending.delete(id);
  reports.push({
    slug: facts.slug,
    decision: verdict.decision,
    flags: facts.flags,
    deadline: facts.deadline,
    report: id + '.json',
    sources: facts.sources,
  });
  if (facts.poolUSDC)
    console.log(
      'First prize',
      facts.firstUSDC,
      'USDC of',
      facts.poolUSDC,
      'across',
      facts.places,
      'places',
    );
  console.log(facts.slug, verdict.decision, report.modelAgreed ? 'agreed' : 'corrected');
}

atomic(dir + '/latest.json', { reports, errors, pending: [...pending] });
if (pending.size) {
  process.exitCode = 1;
  console.error('Unfinished jobs:', pending.size);
} else batch.finish();
console.log(
  'Current request:',
  reports.length,
  'verified,',
  errors.length,
  'unverified,',
  pending.size,
  'pending. See .secondlook/latest.json',
);
