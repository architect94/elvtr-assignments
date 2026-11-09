# Evolution of Gaming — Opening-era Work Crew

**ELVTR · Multi-Agent AI for Game Development · Assignment #3: Build an Agent Crew**
**Game:** *Evolution of Gaming* (EOG), my capstone. EOG is a Godot studio-management game: you found a game studio in a garage in **November 1971**, as commercial video games are just beginning, and grow it alongside real gaming history.

I built this workflow for Evolution of Gaming. Most of what my agents produce goes into a larger development push, so for this assignment I focused on one part I could show clearly: researching, balancing, and reviewing early freelance jobs for the game.

## What this crew produces

**An EOG-format content candidate: new freelance contract briefs that open in November and December 1971**, shaped like the game's `source/data/freelance_briefs_v1.json`.

Why: in my first playtest the opening was unplayable for two months. Every ordinary paid contract in the game opens on **1972-01-01**, but the campaign starts on **1971-11-01** and garage rent is **$330/week**. Apart from conditional crisis work, a new founder had no way to earn until January, and by the time the first platform was in reach I had about $1,200 against a roughly $1,800 game. This crew writes the missing early-era jobs: period-plausible tech work a founder could get in late 1971, priced on the game's existing scale. The output is a candidate for my normal EOG pipeline, not a merged game change.

## The crew (3 agents + orchestrator)

| # | Agent | Model | Job | Hands forward |
|---|---|---|---|---|
| 1 | Historical Researcher | Codex | List paid tech work a founder could plausibly get from Nov 1971, with dates, prerequisites, sources and confidence | `research` JSON |
| 2 | Economy & Balance Analyst | Codex | Turn the research into contract briefs on EOG's scale (founder 14 work/week; existing contracts 6 work/$300 and 14 work/$650; rent $330/week) | `briefs` JSON + affordability note |
| 3 | Editor (Content & UI) | Claude | Independently check fields, history and scale; fix small problems; issue a verdict and the final list | verdict, findings, final `briefs` |
| — | **`crew/eog_crew.mjs`** (orchestrator) | — | Creates each stage as a Paperclip issue, injects the previous stage's output into the next brief, polls for the result, validates it, re-arms dropped wakes, saves state for `--resume`, applies the reviewer's verdict as a gate, then runs field/shape checks and an illustrative economy scenario | `output/` |

The agents are members of my EOG studio team in **Paperclip** (a local multi-agent task server). Paperclip is the transport: issues, documents and agent runs. The orchestration logic is in `crew/eog_crew.mjs`. Paperclip itself, its configuration and the agents' standing instructions are not presented as part of this code.

**How it was built.** I designed the workflow, chose the target (the opening-era jobs gap from my playtest) and ran the crew. I worked with Claude to write the orchestrator, the mock tests and this package, and Astra (my ChatGPT agent) reviewed the package before submission. The three agents in the run are my EOG studio agents in Paperclip.

Diagram: `diagram/eog_crew.mmd` (Mermaid source), rendered as `diagram/eog_crew.png` and `.svg`.

![EOG Opening-era Work Crew](diagram/eog_crew.png)

## How this fits my everyday Paperclip workflow

My EOG studio already ran as a multi-agent team in Paperclip before this assignment. Building this crew showed me there are two different ways to orchestrate the same agents, and that they are good at different things.

**Platform orchestration (how I normally work).** Paperclip holds the agents, the issues and the routing. Each agent's standing instructions say how to hand off: post a comment with the verdict and evidence, then assign the issue to the next agent, which wakes them. A Chief of Staff agent decides what happens next, and I approve the big gates (medium findings, merges, scope, releases). The year-end tax chain in `evidence/historical-tax-chain/` worked this way. It is flexible and handles messy, judgment-heavy development work. But the flow is not written down in one place. It emerges from instructions and decisions on the board, so it is hard for someone else to read, rerun or verify.

**Code orchestration (this crew).** `eog_crew.mjs` states the flow explicitly: which agents, in what order, what each one receives, what shape its output must have, what the reviewer's verdict allows, and what the orchestrator checks at the end. Paperclip still supplies the agents and runs them; the script supplies the plan. Anyone can read the stages, run the mock tests, and see how the agents coordinate.

**How I combine them going forward.**
- Use **code orchestration** for repeatable content pipelines with a clear output format: batches of period news items, more opening-era jobs, research → design → review passes on game data. The script makes them reproducible and checks the result's fields and shape before anything enters my pipeline.
- Keep **Paperclip's native routing** for feature development, where the next step depends on what a review or test finds and I need to approve the gates.
- Either way, write the coordination down: a README for what the crew produces, a diagram for who hands what to whom, and the code or instructions that make it happen. Before this assignment my flow worked, but most of it lived only in the board and in agent instructions. Documenting it is what makes it something I can explain, hand to someone else and improve.

## Run it

Requirements: Node 18+, no npm packages, no keys embedded in the code. A live run needs my configured Paperclip server at `http://127.0.0.1:3100` (local-trust board API) with the three agents above and their AI accounts connected inside Paperclip.

```bash
cd crew
node eog_crew.mjs            # live run: about 20-45 minutes, prints each stage
node eog_crew.mjs --resume   # continue an interrupted run from output/run_state.json
npm test                     # 3 mock scenarios (no real agents): ACCEPT_WITH_CHANGES, ACCEPT, REVISE
```

Settings by environment variable: `PAPERCLIP_URL`, `PAPERCLIP_COMPANY`, `STAGE_TIMEOUT_MIN` (default 30), `POLL_SEC` (20), `REWAKE_MIN` (4), `REVIEWER_AGENT` (default `Editor (Content & UI)`).

**Review gate and outputs** (`crew/output/`):
- `ACCEPT` → `freelance_briefs_opening_era.candidate.json`, labelled an accepted candidate (not yet merged). Exit 0.
- `ACCEPT_WITH_CHANGES` → the same candidate file, labelled accepted with changes, with the reviewer's unresolved findings carried inside it. Exit 0.
- `REVISE` → **no candidate file.** The draft and findings are kept as evidence in `review_REVISE_draft_NOT_APPROVED.json`. Exit 3.
- Always: `crew_result.json` (every stage's agent, issue, timing and full output, plus the orchestrator's checks), `run_log.json`, `run_state.json`.

**Handled errors.** If Paperclip is unreachable, the script stops with a message (exit 1). If a stage produces no valid output within its time limit, it stops (exit 2). Invalid agent output is logged and the script keeps waiting for a corrected version. If an agent's wake is dropped or its run fails, the assignment is re-armed. Finished stages are saved, and `--resume` continues from the first unfinished one. What I actually observed in the live run is described under Results.

## Results

### Recorded live run — November 1, 2026 (receipts unchanged)

Run `20261102T0140`, started by me at 5:40 PM Pacific (01:40 UTC Nov 2) against my live Paperclip server. **It completed with exit 0. All three stages returned valid output, the reviewer's verdict was ACCEPT_WITH_CHANGES, and the final briefs passed the crew's field/shape validation.** Engine compatibility is still pending: the check used the crew's own field rules, not the game's loader.

The original receipts are preserved unchanged in `evidence/live-run-2026-11-01/receipts/`, with SHA-256 checksums. That run used the earlier version of the script, so its output file is named `freelance_briefs_opening_era.json` and its `crew_result.json` labels the field check `schema: "PASS"` and the economy figure `max_paid_work_cents`. The corrected wording and numbers are below and in `evidence/corrections-2026-11-01/`.

| Stage | Agent | Paperclip issue | Time | What it handed forward |
|---|---|---|---|---|
| 1 · Research | Historical Researcher (Codex) | XAL-222 | 1 min 25 s | 6 kinds of paid work available from 1971-11-01, each with prerequisites, a cited source and a confidence rating: radio/TV/audio repair (high), electronics assembly and wiring, contract programming on a client's machine or time-sharing account, paid hobbyist articles (high), commissioned technical diagrams, and servicing existing non-video coin-op machines |
| 2 · Economy design | Economy & Balance Analyst (Codex) | XAL-223 | 1 min 56 s | 5 contract briefs in the `freelance_briefs_v1.json` field layout, plus an affordability trace (see below). The Analyst left out paid articles because acceptance and payment timing is unproven |
| 3 · Review | Editor (Content & UI) (Claude) | XAL-224 | 28 min 33 s (see below) | **ACCEPT_WITH_CHANGES**, 7 findings (1 MEDIUM, 6 LOW). Rewrote two lines of flavor text (no "audience" yet in 1971; "gamers" reads as a modern term). Checked pay per work for every brief ($46.43–$47.50 against the existing $50.00 and $46.43) and confirmed every brief traces to a research row. One LOW finding notes it could not inspect the game's source file itself. **MEDIUM:** not proven that the first payout lands before the first weekly rent bill, since pay arrives on completion; that needs a check inside the game engine |

**EOG-format content candidate** from the run (`evidence/live-run-2026-11-01/receipts/freelance_briefs_opening_era.json`):

| id | Opens | Work | Pay | Data | Title |
|---|---|---|---|---|---|
| contract.radio_bench_v1 | 1971-11-01 | 8 | $380 | 2 | The Radio Hums Along |
| contract.wiring_batch_v1 | 1971-11-01 | 10 | $470 | 3 | Wires Before Empires |
| contract.client_report_v1 | 1971-11-08 | 14 | $650 | 4 | Numbers Before High Scores |
| contract.switch_diagrams_v1 | 1971-11-15 | 6 | $280 | 1 | Which Switch Is Which? |
| contract.quiz_service_v1 | 1971-12-01 | 12 | $560 | 3 | The Quiz Machine Objects |

**What went wrong and how it recovered.** Two minutes into stage 3, the Claude account behind the Editor was signed out (`OAuth token revoked`, 5:43 PM). The orchestrator kept running. It logged each failed attempt, kept stages 1 and 2, and re-armed the stage 3 assignment every 4 minutes (5:47, 5:51, 5:56, 6:00, 6:04, 6:09). I signed Claude back in at about 6:10, and Claude, watching Paperclip with me, re-armed the issue once by hand at 6:11 rather than wait for the script's next cycle. That attempt succeeded, and the script picked up the review and finished at 6:11. That is why stage 3 shows 28 minutes; the review itself took under a minute. The log repeats the same failed run on every 20-second poll, so `run_log.json` is noisy; the flow was unaffected.

### Affordability — three different calculations, none of them a payout-timing proof

Recomputed from the unchanged live briefs in `evidence/corrections-2026-11-01/economy_recheck.json`. Nine weeks of rent from Nov 1 to Jan 1 is $2,970.

| Calculation | Assumption | Paid work | vs rent |
|---|---|---|---|
| Orchestrator scenario (recorded in the run) | Repeat the single job with the best pay per work (radio, $47.50/work), as many whole times as fit in 14 work per week | $3,420 | 115% |
| Best whole-job mix (comparison, added after the run) | Best combination of whole jobs that fits 14 work each week, e.g. radio + diagrams = $660 | $5,740 | 193% |
| Analyst's estimate (stage 2) | One wiring job per week: eight $470 payments against nine rents reserved through Jan 1 | $3,760 | saves $790 |

The recorded 115% is an **illustrative scenario, not a maximum.** The radio job pays best per work but only fits once in 14 work, while other jobs or mixes earn more in the same week. The Analyst's $790 uses a different assumption again. The Analyst also showed the trade-off: skip two weeks to work on a game and the balance is −$150, which is the time-versus-money choice I wanted in the opening. **None of these models the engine's real work accrual, completion-only payout, or rent timing.** The reviewer's MEDIUM finding stays open.

### Later code changes (not part of the recorded run)

The run used the script as it stood at 5:40 PM. `evidence/live-run-2026-11-01/eog_crew.reconstructed-as-run.mjs` is a reconstructed as-run version, made by reverting the edits made after the run started; the original file on disk had been overwritten. The full difference to the submitted `crew/eog_crew.mjs` is in `reconstructed-as-run-to-submitted.diff`. Changes since the run:
1. **During the run's outage:** a `REVIEWER_AGENT` setting to swap stage 3 to a Codex-backed agent, with a guard so a swapped reviewer gets a fresh issue on `--resume`. Mock-tested, not used in the live run.
2. **After review (corrections, 2026-11-01):** the reviewer's verdict is now a gate (`REVISE` writes no candidate and exits 3; `ACCEPT_WITH_CHANGES` carries unresolved findings), the economy figure is relabelled as an illustrative scenario, the field check is labelled field/shape validation with engine compatibility pending, and the output is named as a candidate. Logs now say "valid output received" instead of "accepted" for a stage, to keep valid separate from approved.

### Mock tests (not the demonstration)

`npm test` runs the orchestrator against `crew/test/mock_paperclip.mjs`, whose fake agents return canned JSON. **3/3 scenarios pass** on the corrected code: ACCEPT_WITH_CHANGES with a deliberately dropped wake (recovered; candidate carries the unresolved finding), ACCEPT (candidate, no LOW findings carried), and REVISE (no candidate file, draft kept and labelled NOT APPROVED, exit 3). Log: `evidence/corrections-2026-11-01/mock_tests_3_scenarios.log`. The earlier single-scenario log from before the corrections is in `evidence/mock-test-2026-11-01-before-corrections/`. Mock tests prove the routing, recovery and gate logic only; they are not evidence about the real agents.

### Historical evidence — the same studio team on a real EOG feature (October 29–30, 2026)

`evidence/historical-tax-chain/` documents an earlier chain of the same Paperclip studio: Studio Systems Architect (XAL-107) → Build & Release Technician pre-check (XAL-143) → independent Editor review (XAL-149) → Chief of Staff merge → Studio Loop QA (XAL-154). It delivered EOG's year-end tax accounting, merged at `ecd0e8c47eb77f27c80722b5d012105ae26da00f`. **All 17 required suites passed. Across all 20 executed suites: 18 PASS, 1 FAIL, 1 TIMEOUT** (the extra guidance test failed; the garage-chapter test timed out at 300.4 s). Some worker runs ended `cancelled` on reassignment after their handoff. That chain was routed by Paperclip's own handoff-and-assign mechanism, **not** by this script; it is included as context for how the team works. Nothing in it is re-run or re-claimed here.

### Not done yet

- The candidate briefs are **not merged into the game.** They go through my normal EOG pipeline first: resolve the MEDIUM payout-timing finding, check them against the game's loader, then build, review and regression-test.
- No live agents were re-run for the corrections.

## What's in the folder

```
README.md                                   this file
crew/eog_crew.mjs                           orchestration code (submitted version)
crew/package.json                           run scripts; no dependencies
crew/test/                                  mock Paperclip + 3-scenario mock test runner
crew/output/                                where a run writes its results (README only here)
diagram/eog_crew.mmd|.png|.svg              crew diagram (source + renderings)
evidence/live-run-2026-11-01/receipts/      the recorded run's output, unchanged, with SHA256SUMS.txt
evidence/live-run-2026-11-01/               reconstructed as-run script + diff to the submitted version
evidence/corrections-2026-11-01/            corrected affordability calculations + mock test log (3 scenarios)
evidence/mock-test-2026-11-01-before-corrections/   earlier mock log
evidence/historical-tax-chain/              earlier XAL-107 chain: README, diagram, sanitized receipts
```

No credentials or tokens are included, and personal paths are redacted. The run logs contain an `OAuth token revoked` error message, not a token.
