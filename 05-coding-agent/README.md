# Evolution of Gaming — Goal-oriented Coding Agent (ELVTR Assignment #5)

**Status: scaffold.** The loop, gap detection and code-writing step are written and tested against a mock project. `priority_score()` is not written yet (Zach writes it), the live run on the game has not happened, and this README is a skeleton to be filled in after the run.

**Game:** Evolution of Gaming (EOG), a Godot 4.5.2 studio-management game opening 1 November 1971.

**Goal the agent works toward** (`agent/backlog.json`): a new player can start in November 1971 and play to a first release on a phone without hitting a dead end or a wrong date.

## The four parts the assignment asks for

| Part | File | What it does |
|---|---|---|
| `priority_score()` | `agent/priority.mjs` | one number per task; the loop does the highest first. **Written by Zach.** |
| Gap detection | `agent/gaps.mjs` | runs each task's checks against the real project (file exists, text present or absent, a command exits 0). A task is open while any check fails. |
| Code writing | `agent/coder.mjs` | sends the task, its allowlist, the current files and the last failure to the model; gets whole-file replacements back |
| Iteration loop | `agent/loop.mjs` | rank → pick → write → check → feed the failure back → repeat (3 tries), then pass with a receipt or restore the files |

Two rules the loop enforces, not the model: writes outside the task's allowlist are refused, and a task that never passes leaves the project exactly as it was.

## Run it

```
cd agent
npm test                 # 11 checks on a mock project: no key, no Godot
npm run test:priority    # 4 checks on priority_score(); red until it is written
npm run plan -- --root C:\eog\a4          # rank the real backlog, write nothing
npm start -- --root C:\eog\a4             # close the top gap (needs ANTHROPIC_API_KEY in the shell)
```

## TO WRITE AFTER THE LIVE RUN

- **What the agent built:** the feature, the commit, the suite counts.
- **Why `priority_score()` is the way it is:** the formula, what it ranked first and why, one ranking it got wrong.
- **What I changed by hand:** every manual edit after the agent stopped, and why the agent could not do it.
- **What failed:** attempts that did not pass, with the receipt in `evidence/`.
