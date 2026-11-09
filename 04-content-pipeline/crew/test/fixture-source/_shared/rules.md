# Standing rules

One home for every rule that outlives a task. A brief may narrow these; it may not loosen them. Dated lines are the day Zach decided. When a rule changes, change it here and leave a dated line in `records/decisions/`.

## Authority (from the XAL-7 register, 2026-10-20)

1. The GDD is the design authority. `docs/gdd/` holds the committed copies; the live documents on Paperclip issue XAL-7 (`evolution-of-gaming-master-gdd-v1-39`, `eog-ceo-and-systems-intake-v1-39`, the class GDD rev 7, the accepted prototype plan of 2026-10-29) are the current revisions. A newer *proposal* (v1.40) does not supersede approved design until Zach accepts it.
2. At task start, before implementation and before the final handoff: read this file, check the live document metadata, read the relevant sections only (master §1, 13, 14, 14A, 15 for scope and gates). Record document key, revision, sections, source commit and who owns dirty work. If revisions changed, read the changed sections and revise the plan before continuing. If sources conflict, stop dependent work and bring the specific conflict to Zach.
3. Distinguish approved design, proposals, open decisions, implementation evidence, test evidence and Zach's acceptance. Later explicit approvals supersede older proposals. A stale handoff is historical evidence, not current design authority.
4. Every brief names permitted files, owner, inputs, deliverable, non-goals, dependency decisions, acceptance checks and stop conditions. One integration owner controls writes; assignments and shared folders are not file locks.
5. Every handoff carries an authority receipt (checked-at time; keys/revisions/sections; checkpoint; changed requirements and impact; designed / implemented / tested / accepted status; unresolved decisions). If the live sources are unreachable, say so and stop dependent changes.
6. GDD §6C wins over a brief when they conflict (2026-10-22).

## Working rules (handoffs README, 2026-10-23)

1. Every task has one owner; only the owner changes things for that task.
2. Change one thing at a time, and write down the check that proves it worked.
3. Wake one agent at a time and read its result before waking another.
4. Done means the agreed evidence exists (a real commit id, an uploaded file), not that a run exited cleanly.
5. If the same problem fails twice, stop and write an escalation note instead of trying a third idea.
6. Nobody edits agent settings while another assistant is repairing them. Paperclip configuration is Claude's; Astra holds read-only.
7. Notes live in this repo on GitHub, so they match the real project.

## Zach's gates (2026-10-27, 2026-10-30)

- Zach decides: MEDIUM and BLOCKING findings, merge conflicts, pushes of anything but `main`, releases, purchases, new agents, scope. Everything else moves on its own.
- Work the Editor accepts with nothing above LOW goes into `main` without waiting; the Chief of Staff is the integration owner. Accepted design packages become the baseline the same way (content-lane rule): three-line summary for Zach on XAL-7, Zach amends later.
- The Chief of Staff or Editor opens the follow-up fix task itself when a review returns ACCEPT or ACCEPT_WITH_CHANGES with only LOW / CAN WAIT items.
- Queued tasks activate as soon as their dependencies clear. Never two builders on one checkout.
- Any agent's timeout may be raised at once when it blocks work (standing pre-approval).
- No saves matter; every version starts fresh. Do not spend effort on migration or backward compatibility.

## Build and test

- Test first: a failing check before the fix, the passing check after, both logged. Scoped suites run per change; the broad suite and the regression baseline belong to Studio Loop QA after a merge.
- Report counts exactly: suites run, checks, failures, timeouts. Never "all tests passed" when one timed out. Unknown is not zero.
- Godot 4.5.2 (`6ce3de25a`), headless, `--path source --script res://tests/<suite>.gd -- --normal-test`, isolated APPDATA per suite. No Python on the laptop: scripts that need it run from Claude's cloud session.
- Keep the laptop awake during builds; Paperclip cancels after ~30 minutes of silence. Both the Paperclip server window and a Claude terminal must be open before Paperclip work.

## Review

- Reviews are read-only and name the commit reviewed. Verdicts: ACCEPT, ACCEPT_WITH_CHANGES, REVISE, with findings by severity (BLOCKING / MEDIUM / LOW) and a "not proven" list in the builder's own words.
- Two Editors: systems (Claude) and Content & UI (Claude, Sonnet). A change that crosses domains gets both reviews; merge waits for both.
- Rendered-continuity acceptance for characters = harness metrics plus Zach's own visual judgement of the capture (2026-10-30).

## Push, release, record

- The Chief of Staff pushes `main` to GitHub after every accepted merge, before any release is cut (2026-10-30).
- At the end of each day or package, a debug APK is published as a GitHub release (`architect94/evolution-of-gaming`) so Zach can test in his off time. The APK's SHA-256 goes in the handoff.
- Every session ends with a handoff in `records/handoffs/` from the template, and the hub updated: a `run` for the task, `complete`/`progress`/`action-state` on the star, a `decision` for anything that is Zach's.
- Never put credentials, tokens or login details in any file here.

## Design constants (decided; change only through a decision record)

- Opening date 1971-11-01 (2026-10-29). Real chronology first; fictional names; embellishment layered on top. Class demo transition: coin-op cabinet to home console, September 1972.
- Research-year rule: broad (anything 1972-or-earlier opens day one) — on the audit branch, lights when merged (2026-11-01).
- Early income: paid jobs and publisher/contract work available from the opening so a careful founder is never cash-dead before the first platform (2026-10-30).
- Opening story: humorous; rumors of coin-op video games; the garage move stays; no library (2026-10-30).
- Money ledger: journal every settlement on the settled date, keep the original due date as reference. Year-end tax: every bill deducted once; tax bill due no later than Jan 7 (GDD Table I, 2026-10-27).
- Characters: 8 facing directions; build the system with placeholder art first, draw the founder after; one system for every room and every founder/employee (2026-10-27).
- Menus: one tap to pick, one tap to act, press-and-hold to peek, explicit Unassign; the liquid-motion pass is parked (2026-10-30).
- Interface assets size to every phone and to PC (2026-10-27).
- Firm deadline: first playable loop by the end of November 2026.
