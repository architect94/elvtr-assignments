# Provenance and interpretation

Original retained QA artifact directory:

`<USER_HOME>\.paperclip\instances\default\research\eog-builds\xal-107\post-merge-ecd0e8c\`

Artifacts were produced October 29, 2026 Pacific / October 30 UTC, then inspected read-only for this draft. No tests or agents were executed for this packaging work.

`REPORT.md` identifies merge `ecd0e8c47eb77f27c80722b5d012105ae26da00f`, parents `3742a89a30b910b2a00d2ec8af45539b2ebc0b05` and `284d504cbbcb69234bbfe9757eec052dcfb95e23`, engine Godot 4.5.2, 17 required passes and 18/1/1 total suite outcomes. It explicitly withholds broad PASS and identifies missing summaries for both nonpassing extras. This report was inspected; the selected API QA comment records the same bounded result.

`results-reviewed.sanitized.json` preserves all 20 suite names, outcomes, reported count strings, exit/signal/timeout/duration/head fields. Absolute commands were omitted. The five stdout files are unchanged copies; original source hashes are included. The two stderr derivatives replace the local home prefix with `<USER_HOME>`; their original hashes are recorded. Sanitized output is not claimed byte-identical to its source.

The API snapshot `linked-tax-chain.json` retains selected comments and role/run statuses for XAL-107, XAL-143, XAL-149 and XAL-154. This is a newly read snapshot of historical records, not a fresh execution. The older `live-check.json` records the earlier same-session server checkpoint and eight example historical run records; its unrelated examples are not represented as this tax chain.

Key comments:

- Architect implementation: `3e14dc5d-4a42-4a51-90eb-af7693f8f960` (original intermediate implementation at 6075d9d; later bounded pre-check pins cumulative head 284d504).
- Technician bounded PASS: `fcce02ec-82c1-4bbb-ac21-c90503d649e9`.
- Editor ACCEPT: `7cefbec3-a78e-4db8-8bbc-e434cd87c77e`.
- Chief of Staff merge: `cd60871f-cf69-474d-a021-d495157e3766`.
- QA completion: `24a8eaa6-5d07-4a7a-81ab-fc15dc2321f4`.
- Board disposition: `f1b669d3-8e76-4ac0-b44e-6c5f0414d845` (posted as local-board; text identifies Claude).
- Final bounded closure: `a0413587-106a-41b5-a8da-fd04da881a5e`.

Current instruction files for Architect and Chief of Staff were inspected for routing behavior. They specify handoff comments followed by supported issue assignment with status todo, which wakes the assignee. They describe rules/API usage, not a located standalone user-authored orchestration program. No denied Git inventory was retried through another route.

The Mermaid diagram documents handoffs and data for this linked historical chain. Its cyclic routing edge describes native Paperclip behavior, not newly authored or tested orchestration code. The original draft and ZIP remain unchanged. No external upload, submission or live-task mutation was performed.

Final packaging note (2026-11-01): the local Windows home folder was replaced with `<USER_HOME>` in this file and in `linked-tax-chain.json`, so those two files are no longer byte-identical to the draft v2 copies. `original-source-hashes.json` refers to the original retained QA artifacts, not to these packaged copies. The diagram's former "remaining gap: code not included" node was reworded because this submission now includes orchestration code (`crew/eog_crew.mjs`); that historical chain itself was routed by Paperclip handoffs, not by the script.
