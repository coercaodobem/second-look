# Second Look

[Watch the captioned demo](https://coercaodobem.github.io/second-look/) · [Direct MP4](docs/demo.mp4)

Which contest warrants a closer look before I spend a day building for it? Second Look reconciles make.fun listings with their public requirements. It distinguishes first prize from total prize money, checks every prize band, and flags entry conditions before a person signs anything.

## Local run

Use Node.js 22.18 or later and a running local Ollama installation with llama3.2:3b. No hosted model key is needed. The two source calls for each competition require internet access.

    npm ci --ignore-scripts
    npm test
    node run.mjs desk-sharpe-climb-20261224 best-curling-game-20261228-2125

Use currently open make.fun competition slugs in place of expired examples. Read the reports under .secondlook. Only the two public make.fun JSON endpoints are queried for each slug. Omega sends the local model a list of verified conditions without raw posts, usernames or wallet details.

## Recovery

Run one CLI process per working directory. The request is saved before the first fetch. Stop the process during collection or analysis, then immediately run `node run.mjs` with no arguments in the same directory and OS account. The collector skips acknowledged inputs and Omega reclaims stale work. A different request cannot replace unfinished work. A changed source may produce a new evidence ID. Repeating the original arguments fetches fresh evidence, including previously unavailable sources.

Read **.secondlook/latest.json** after the command finishes. It lists only the current request, with sources, report paths, rejected inputs and pending IDs. Exit 2 means at least one input could not be verified. Exit 1 means unfinished work. Keep the local Omega key and store private. This checks process interruption, not disk loss or concurrent writers.

## Judge walkthrough

1. [Try the browser check](https://coercaodobem.github.io/second-look/#trial). Select “Safe to enter” and advance to the deadline. The same decision function used by the CLI corrects the answer. The browser uses synthetic data.
2. Run `npm test` offline. The 24-case matrix combines four conditions, two times and three supplied labels. Eight agree and sixteen require a correction by construction. This measures rule behavior, not model accuracy.
3. Run `python3 interrupt.py` from a fresh install. The harness kills the collector after one durable receipt, kills the restarted worker during inference, then resumes without inputs and replays the original request. On 1 January 2027 the example produced two reports, zero pending and two reused on replay. One event was closed and the other required a session log. Live terms can change.

## Limits

A report is a timestamped review, never permission to sign or spend. Check the current rules again before acting. The sponsor's API reports funding. This tool does not check the chain independently. A conflict stops the source check. The model ranks concerns, with deterministic rules enforcing privacy, cost and expiry priority. Only a limited USDC contest format is supported. No entries, messages or payments are submitted.

An unknown or conflicting source produces an unverified notice and exit code 2, while the remaining requests continue. Exit code 1 signals a worker problem. A recovery does not refresh the original observations. Supply the slugs again to check for new facts.

For a **child-process** recovery test, use a fresh copy without a .secondlook directory. Run `python3 interrupt.py` there. This starts its own CLI child, waits for Omega to report active work, stops only that child and checks recovery and deduplication on live public inputs. Keep the same launch directory for recovery. The local test suite uses synthetic data without a network or a running model.

## Future AGI Hacks

Problem 05, research and knowledge work. Track 01, best agent for a real job. The recurring user is Property, which checks paid opportunities for a solo operator. The operator needs to reconcile listings, prize splits, login conditions and data-sharing rules. The deliverable is a review report, never a transaction or entry.

Node.js reads an allowlisted pair of public endpoints per competition. The verifier reconciles amounts in integer units and rejects conflicting terms. Future AGI Omega manages durable jobs, claims, recovery and local inference. Ollama ranks applicable conditions. The deterministic check retains the safer source-backed outcome on disagreement. Identical evidence, prompts and model IDs share a queue key. Reports include both source URLs and an evidence digest.

The video shows a recorded local CLI run through a separate display for legibility. The interruption and replay are real. The example of an unsupported model label comes from a previous run. In two repeat runs the same model gave different answers. See test/facts.test.mjs for how the verifier handles a fabricated fee, conflicting prize bands, stale decisions and unreachable events.

This project was built during the event with OpenAI Codex. The Property project predates December 15. Its separate opportunity tracker inspired this use case. Its private code, account data and credentials are excluded. Second Look uses a new public contest adapter and a standalone Omega workflow. The two demo competitions are historical examples and their status can change.

## Taskmarket listing checks

The same durable workflow accepts taskmarket: followed by a public task's full 0x-prefixed ID. You can inspect terms without a model or job queue using node taskmarket.mjs followed by that ID. The reader uses only the public task endpoint. It does not import a wallet, sign, submit, accept work or buy access.

The adapter flags expired or unavailable listings, account verification, deposits and proposal or bidding processes. A payment review is always required. Its amount is the listing's declared net budget in atomic units, not a verified individual award, payment or USDC conversion. Tempo uses the OUSD label. Private or incomplete listings fail validation. Listing descriptions, usernames and wallets are not sent to the model. A live public Tempo task was checked through Omega with the local llama3.2:3b model. The identity verification gate was retained. This single run does not establish general accuracy or payment availability.

## Future AGI evidence · 1 January 2027

[Interactive evidence](https://coercaodobem.github.io/second-look/proof.html) · [Trace screenshot](docs/trace.png) · [Scores screenshot](docs/scores.png). The final 24 seconds of the demo show these results.

The TraceAI Python SDK recorded one complete CLI review of best-curling-game-20261228-2125. Each child span measures a wall-clock interval between observed milestones, including startup and polling where applicable. The in-memory exporter keeps the run local. [Trace data](docs/trace.json) contains the shared trace ID, durations and outcome. The decision to review session disclosure was supported by the terms.

The Agent Learning Kit exact-match evaluation exposed a gap in the decision function when given damaged restored facts directly. A missing deadline still produced signature_review. An unknown gate could become the verdict. Normal source parsing already rejects many malformed inputs. We now validate the restored deadline and every gate before ranking, abstain on invalid facts and exclude these from verified CLI reports. [Before](docs/before.json) 5/9, [after](docs/after.json) 9/9. The nine paired synthetic examples are regression checks used during development, not an estimate of model accuracy or unseen performance.

From a full Git clone with the CLI prerequisites above and Python 3.13, run in a clean virtual environment:

    pip install agent-learning-kit==0.3.9 fi-instrumentation-otel==1.5.3
    python evidence/trace_run.py best-curling-game-20261228-2125
    python evidence/evaluate.py --baseline
    python evidence/evaluate.py

The baseline loads the verifier from commit 9993f85. No model is used to score the labels. The trace needs a reachable public listing and local Ollama. Source terms, timing and model answers can change.
