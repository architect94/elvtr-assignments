# ELVTR — AI for Game Design: class assignments

Zach Sutterfield's assignment submissions. Capstone game: **Evolution of Gaming** (EOG), a Godot 4.5.2 studio-management game opening 1 November 1971.

| # | Assignment | Folder | Submitted | What was turned in |
|---|---|---|---|---|
| 1 | Game Design Document — first draft | [`01-gdd-draft/`](01-gdd-draft/) | 20 Oct 2026 | class GDD v3 (PDF, Word, TXT) |
| 2 | Final GDD with agent stress test | [`02-gdd-final/`](02-gdd-final/) | 25 Oct 2026 | final class GDD (PDF, TXT): six-reviewer agent stress test in three rounds, designer review, Tables A–J with worked examples |
| 3 | Build an Agent Crew | [`03-agent-crew/`](03-agent-crew/) | 1 Nov 2026 | three EOG studio agents (Historical Researcher → Economy & Balance Analyst → Editor) on a local Paperclip board, producing opening-era freelance briefs; mock tests, diagram, live-run receipts, review corrections |
| 4 | Content Pipeline (GDD as source) | [`04-content-pipeline/`](04-content-pipeline/) | 8 Nov 2026 | retrieve → research → write → deterministic validate → critic → engine load; three content files the game loads; live run with critic ACCEPT and a red load gate that withheld approval |
| 5 | Goal-oriented Coding Agent | [`05-coding-agent/`](05-coding-agent/) | 15 Nov 2026 | an agent that scores a backlog, finds the gaps, writes Godot code inside an allowlist and checks it with the engine; live run built two fixes in the game (empty Platform step, founder-screen date), each in one attempt with a green suite |
| 6 | Style Enforcer (Generator → Evaluator → Refiner) | [`06-style-enforcer/`](06-style-enforcer/) | ready 18 Nov 2026, due 22 Nov | a loop that rewrites the game's five opening story letters against a rubric built from the game's own data (stand-in names, chronology, period words, voice), with no human inside it; five live runs on the subscription, the last accepting 5/5 after one rubric decision by the owner; three letters written into the game on a reviewed branch |
| 7 | Complete AI Dev Pipeline | [`07-complete-pipeline/`](07-complete-pipeline/) | 29 Nov 2026 | the game's living title screen made end to end: direction → brief → 9 storyboard passes by the art agent → a layered Godot scene → wired into the game, tested and shipped to a playable itch.io link; one-page README plus a long-form audit with measured costs and a mid-project 95% cut in test time |

Each folder is self-contained with a `README.md` saying what was asked and what was turned in. Assignment 6 carries `loop/` (`npm test` runs it with a scripted model, no keys) and `evidence/` (one folder per live run, every round's letter, score and reason). Assignment 5 carries `agent/` (`npm test` runs it on a mock project with no keys) and `evidence/`. Assignments 3 and 4 also carry `crew/` (the code; `npm test` runs it against a mock board with no keys), `diagram/`, and `evidence/` with the receipts of the live run.

Related repositories (private):

- [architect94/GDD-s](https://github.com/architect94/GDD-s) — the design documents: the final class GDD and the master GDD
- [architect94/evolution-of-gaming](https://github.com/architect94/evolution-of-gaming) — the game itself
