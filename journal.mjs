import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collect } from './batch.mjs';
import { hash } from './facts.mjs';

export function atomic(path, value) {
  writeFileSync(path + '.tmp', JSON.stringify(value, null, 2), { flush: true, mode: 0o600 });
  renameSync(path + '.tmp', path);
}
export function request(dir, args) {
  const path = join(dir, 'request.json');
  let state;
  if (existsSync(path)) {
    const { data, digest } = JSON.parse(readFileSync(path, 'utf8'));
    if (!data || digest !== hash(data) || data.version !== 1)
      throw Error('Invalid saved request. Preserve the working directory for review.');
    state = data;
  }
  const inputs = [...new Set(args)].map((x) =>
    /^(?:[a-z0-9][a-z0-9-]{0,134}|taskmarket:0x[a-f0-9]{64})$/.test(x) ? x : 'invalid identifier',
  );
  if (state && !state.done && inputs.length && hash(inputs) !== hash(state.inputs))
    throw Error('Unfinished request. Run node run.mjs to resume first.');
  if (inputs.length && (!state || state.done))
    state = { version: 1, inputs, results: [], done: false };
  if (!state) throw Error('Supply a competition slug or taskmarket:0x… to start.');
  const save = () => atomic(path, { data: state, digest: hash(state) });
  save();
  return {
    state,
    async ingest(queue, fetchDoc, progress = () => {}) {
      for (const slug of inputsRemaining(state)) {
        let id;
        const errors = await collect(
          [slug],
          async (facts) => {
            id = await queue(facts);
          },
          fetchDoc,
        );
        if (!errors.length && !/^[a-f0-9]{64}$/.test(id)) throw Error('Missing queue receipt');
        state.results.push(errors.length ? { error: errors[0] } : { id });
        save();
        progress(state.results.length);
      }
    },
    finish() {
      if (state.results.length !== state.inputs.length) throw Error('Incomplete request');
      state.done = true;
      save();
    },
  };
}
function inputsRemaining(state) {
  return state.inputs.slice(state.results.length);
}
