# ELVTR — AI for Game Design: class assignments

Zach Sutterfield's assignment submissions. Capstone game: **Evolution of Gaming** (EOG), a Godot 4.5.2 studio-management game opening 1 November 1971.

| # | Assignment | Folder | Submitted | What was turned in |
|---|---|---|---|---|
| 3 | Build an Agent Crew | [`03-agent-crew/`](03-agent-crew/) | 1 Nov 2026 | three EOG studio agents (Historical Researcher → Economy & Balance Analyst → Editor) on a local Paperclip board, producing opening-era freelance briefs; mock tests, diagram, live-run receipts, review corrections |
| 4 | Content Pipeline (GDD as source) | [`04-content-pipeline/`](04-content-pipeline/) | 8 Nov 2026 | retrieve → research → write → deterministic validate → critic → engine load; three content files the game loads; live run with critic ACCEPT and a red load gate that withheld approval |

Each folder is self-contained: `README.md` (what, why, what the critic caught), `crew/` (the code; `npm test` runs it against a mock board with no keys), `diagram/`, and `evidence/` with the receipts of the live run.

Related repositories (private):

- [architect94/GDD-s](https://github.com/architect94/GDD-s) — the design documents: the final class GDD and the master GDD
- [architect94/evolution-of-gaming](https://github.com/architect94/evolution-of-gaming) — the game itself
