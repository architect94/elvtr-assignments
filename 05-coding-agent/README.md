# Evolution of Gaming — Goal-oriented Coding Agent (ELVTR Assignment #5)

**Game:** Evolution of Gaming (EOG), a Godot 4.5.2 studio-management game that opens on 1 November 1971.

**What this is:** an agent that is given a goal and a backlog, decides what to work on, finds what is missing, writes the code, and checks its own work against the real game engine before it is allowed to call anything done.

**Result of the live run (15 Nov 2026):** the agent built two things in the game, each in one attempt, each accepted by a Godot test suite. The code is on the branch `task/a5-agent` of the game repository (commits `f18ea3f` and `69dc146`). It is not merged to the game's main branch yet; that needs the studio's review and merge gate.

## The goal

From `agent/backlog.json`: *a new player can start in November 1971 and play to a first release on a phone without hitting a dead end or a wrong date.* The five backlog tasks all come from one phone playtest of the 9 November build.

## The four parts

| Part | File | What it does |
|---|---|---|
| `priority_score()` | `agent/priority.mjs` | gives each open task one number; the agent works on the highest |
| Gap detection | `agent/gaps.mjs` | runs each task's checks against the real project: a file exists, text is present or absent, a command exits 0. A task is open while any check fails. |
| Code writing | `agent/coder.mjs` | sends the task, its allowlist, the current files and the last failure to Claude (Anthropic API); gets back exact-text edits for existing files and whole contents for new ones |
| Iteration loop | `agent/loop.mjs` | rank, pick, write, check, feed the failure back, repeat up to three times; then pass with a receipt, or put every file back as it was |

Two rules are enforced by the loop, not left to the model: a write outside the task's allowlist is refused, and a task that never passes leaves the project untouched.

## What the agent built

**1. The Platform step explains why it is empty** (`platform-empty-reason`, ranked first at 3.20).
In November 1971 no platform exists yet, so the Platform step of Create a game showed a title and a Back button and nothing else. The agent added a `platform_empty_reason()` helper and a label named `PlatformEmptyReason` to `source/scripts/decision_card.gd`: "No platform exists yet. Paid work on the Work sheet is the way to earn until one arrives." It also wrote its own test, `source/tests/test_platform_empty_state.gd`. Godot result: 5 checks, 0 failures. One attempt. 36,908 tokens in, 2,006 out.

**2. The founder screen shows the real opening date** (`founder-date`, ranked next at 2.00).
The founder screen printed a hard-coded "1 January 1972". The agent added `opening_date_label()` to `source/scripts/main.gd`, which reads the campaign's start date, and used it in place of the literal. Checks: the literal is gone, and the existing `test_campaign_opening_date` suite still passes (14 checks, 0 failures). One attempt. 51,444 tokens in, 1,311 out.

After the first task passed, the agent's next run saw it as done, unblocked the task that depended on it, re-ranked, and moved to the next one without being told which.

Receipts: `evidence/20261116T0244/platform-empty-reason.json` and `evidence/20261116T0328/founder-date.json` (every attempt, every check, the model's own note, token counts). The Godot result files are in the game branch under `evidence/regression/a5-agent/`.

## How `priority_score()` decides

```
value  = player_impact, doubled if the task blocks the playable loop
cost   = effort, raised to the power 1.5 when five or fewer days remain
score  = value / cost, shrunk by risk (x1.00 at risk 1, x0.50 at risk 5), divided by (1 + failed attempts)
```

- Blocking the loop doubles value because a dead end stops a playtest; a wrong label does not.
- Risk shrinks the score instead of being subtracted, so a risky task is worth less but never negative.
- Each failed attempt pushes a task down, so the agent moves on instead of spending the evening on one problem.
- Close to the deadline, effort costs more, so small sure fixes beat large ones.

One ranking I would question: the one-time introduction (`intro-once`) scores lowest at 0.67 because its effort is 4, yet in the playtest it was the most visible problem on screen. The formula has no way to say "this is what the player complains about first"; `player_impact` 4 was not enough to carry it.

## What was done by hand, and by whom

This is the honest split.

- **The agent's own code** (loop, gap detection, code-writing step, tests, doctor) was written by Claude (Fable 5.2) working with me in chat, not by me line by line.
- **`priority_score()` was meant to be mine.** I ran out of time on the day, so Claude wrote it with its own default answers to the four design questions. The rule above is Claude's; I have read it and I agree with it except for the ranking noted above. The four judgment numbers on each backlog task were also Claude's starting values and I did not change them.
- **One bug was fixed during the live run.** The agent refused to start its second task because its own Godot result files made the checkout look dirty. Claude changed the check to ignore files under `evidence/` (commit `a07d90f`).
- **Done by me by hand:** creating the API key, importing the project into Godot once before the first run, and every `git commit` and `git push`. My `git add source` also swept in a few unrelated Godot `.uid` files and the suite's scratch save data; they are harmless but are not the agent's work.
- **No hand edits were made to the game code the agent wrote.**

## What this run does not prove

- **The retry loop did not run live.** Both tasks passed on the first attempt, so "feed the failure back and try again" is proven only by the mock tests (`npm test`, 11 checks), where the first attempt is wrong on purpose.
- **The Platform test is thin.** The agent tested its helper function and checked that the label's name appears in the source file. It did not open the real Platform step and look for the label on screen.
- **Neither change has been played on a phone.** The date fix reads a start-date field I have not confirmed by eye in a running game; the suite only proves the game still loads.
- **Three backlog tasks are untouched:** the garage card, touch sounds and the one-time introduction.

## Run it

```
cd agent
npm test                                   # 11 checks on a mock project: no key, no Godot
npm run test:priority                      # 4 checks on priority_score(), then its ranking of the backlog
npm run doctor -- --root C:\eog\a4         # checks key, Godot path and checkout; prints nothing secret
npm run plan -- --root C:\eog\a4           # rank the real backlog, write nothing
npm start -- --root C:\eog\a4              # work on the top open task (needs ANTHROPIC_API_KEY and EOG_GODOT)
```

The live commands need a checkout of the game with Godot 4.5.2 installed. `npm test` and `npm run test:priority` run anywhere with Node 18 or newer.
