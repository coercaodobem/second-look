import { drain } from './work.mjs';
import { collect } from './batch.mjs';
import { brief, decide } from './reviewer.mjs';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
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
const errors = await collect(process.argv.slice(2), async (facts) => {
  const { slug } = facts;
  const id = hash([model, agent.instructions, brief(facts), facts]);
  const row = await ctl.submitIfAbsent(
    agent,
    { input: brief(facts) },
    (rows) => rows.some((x) => x.metadata?.id === id),
    { metadata: { id, facts } },
  );
  console.log(slug, row ? 'queued' : 'reused', id.slice(0, 10));
});
for (const { label, reason } of errors) {
  console.error(label, 'unverified:', reason);
  process.exitCode = 2;
}
await drain(ctl, (id) => console.log('running', id));
for (const row of await store.list()) {
  const { id, facts } = row.metadata;
  if (row.status !== 'succeeded') {
    console.log(row.status, row.error?.slice(0, 140));
    process.exitCode = 1;
    continue;
  }
  const pick = row.output?.content?.trim();
  const verdict = decide(facts, pick);
  const report = {
    recovered: row.checkpoints.some((c) => c.status === 'queued'),
    ...facts,
    ...verdict,
    sourceHash: hash(facts),
    run: row.id,
    checkedAt: row.createdAt,
  };
  const file = dir + '/' + id + '.json';
  writeFileSync(file + '.tmp', JSON.stringify(report, null, 2));
  renameSync(file + '.tmp', file);
  console.log(facts.slug, verdict.decision, report.modelAgreed ? 'agreed' : 'corrected');
}
