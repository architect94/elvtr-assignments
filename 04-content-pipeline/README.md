# Evolution of Gaming — Opening-era Content Pipeline (ELVTR Assignment #4)

**Game:** Evolution of Gaming (EOG), a Godot 4.5.2 studio-management game. You found a one-person game studio in a garage on 1 November 1971 and grow it alongside the real history of the industry.

**What this pipeline makes:** three pieces of content the game loads today, replacing content that is wrong in the current build:

| Output | File the game loads | Why the game needs it |
|---|---|---|
| Opening-era freelance briefs (Nov–Dec 1971) | `source/data/freelance_briefs_v1.json` | every existing brief opens 1972-01-01; a new founder is cash-dead for two months (first playtest, XAL-189) |
| The opening story | `source/data/opening_origin.json` | still says "January 1972" and references a library the designer removed |
| Founder-origin openings (6 profiles, the roster the designer kept) | `source/data/founder_origins_v1.json` → `profiles.*.opening` | same date and library problem, per founder |

**Status (live run `20261107T0251`, 6–7 Nov 2026):** research XAL-227 → write XAL-228 → critic XAL-229 **ACCEPT** on all three files (7 LOW findings, nothing above) → load XAL-230 **RED, not approved** (pipeline exit 3, `LOAD FAILED`). The three files are kept in `crew/output/files/` as evidence; nothing was merged. Receipts in [`evidence/live-run-2026-11-07/`](evidence/live-run-2026-11-07/) (`crew_result.json`, `run_log.json`, `retrieval.json`, the three files, `SHA256SUMS.txt`).

### The load result, exactly (XAL-230, branch `task/xal-225-content-pipeline`, commit `6386628`, Godot 4.5.2 `6ce3de25a`, lane B)

| Suite | Checks | Failures | Exit | Seconds | Reading |
|---|---|---|---|---|---|
| `test_garage_earned_routes` | 637 | 0 | 0 | 158.5 | pass — the new briefs load and the earned-route sim completes for every founder |
| `test_founder_origins` | unknown | unknown | timeout | 153.4 | fatal at `test_founder_origins.gd:97` (`'review'` on a Dictionary) after "Start actual first game" / "Production reaches release within budget" failed |
| `test_garage_story_closure` | unknown | unknown | timeout | 138.2 | fatal at `test_garage_story_closure.gd:71` (`'id'`) after "Start Lantern Run" / "Actually release Lantern Run" failed |
| `audit_founder_openings` | 766 | 159 | 1 | 66.0 | every failing check is "initial game starts" / "completes and releases without bankruptcy" / "Training spends $250 plus $420 bills" |

What this says and does not say. The content loaded: the suites got past parsing and schema into the simulation, and the suite that exercises the new briefs directly passed with zero failures. The 159 audit failures and both fatals are in the *production and release* simulation ("initial game starts", "reaches release within budget"), not in the opening text, the brief fields or the founder openings — and the audit still asserts the checkout's **$420/week** overhead, which this run did not touch (Zach's $120 decision is recorded, not yet applied). Whether these three suites are already red on `main` is **not proven**: no baseline run of them exists in `evidence/regression/`, and this pipeline does not run the suites on `main` for comparison. So the pipeline did what it is built to do — it did not approve. The next step is one command on the laptop, the same four suites against `main` with no content change; if they are red there too, the content is cleared and the defect is filed against the economy; if they are green there, the content is the cause and the writer gets the failing check names as a correction.

## How it reads the game before it writes anything

Stage 0 (`retrieve`, code) copies the sources the writer may use into `output/retrieval.json`, each with a SHA-256: the class GDD (§2 loop, §3 history, Table G paid work), `_shared/rules.md` (the dated design constants), `platform_catalogue_v1.json` (what hardware exists in November 1971), and the three current data files (their exact schemas and the opening's voice line). Every stage brief quotes from that file; the critic is handed the same file. Nothing is generated from memory of "a 1970s game".

## The pipeline

```
retrieve (code) → research (Historical Researcher, Codex) → write (Content Pipeline Builder, Codex)
   → validate (code; errors go back to the writer, ≤2 corrections) → critic (Editor (Content & UI), Claude)
   → [REVISE once → write again] → load (Build & Release Technician, lane B, 4 suites) → record
```

![pipeline](diagram/eog_content_pipeline.svg)

Transport is the local Paperclip board, as in Assignment #3: one issue per stage, the agent's output as the issue's `crew-output` document, polling, re-arming dropped wakes, resumable state. New in #4: the retrieval manifest, a deterministic validator built from the loaders' real rules, a critic with a per-file verdict, three content types, and an engine load check with exact suite counts.

## The consistency loop (what the critic does)

1. **Deterministic first.** `validateContent()` rejects: wrong field shapes; `introduced_on` outside Nov–Dec 1971; duplicate or colliding ids; pay more than 1.6× the existing maintenance brief per unit of work; an opening without `{cash}` exactly once, or saying "January 1972", or mentioning a library; a founder opening that drops its supporter or uses an unknown placeholder. Errors are posted back on the writer's issue and the issue is re-armed, at most twice.
2. **Judgment second.** The Editor (Content & UI) compares each file to `retrieval.json` and the research: anachronisms (the research names them, e.g. "gamers"), dates and platforms the founder could not know, drift from the opening's voice line (checked with one high-stakes line and one ambient line), and the designer's direction (no library, humorous, garage move stays, first-cabinet beat per decision). Verdict per file. REVISE goes back to the writer once with the findings; a second REVISE stops the run with the draft kept as evidence (exit 3).
3. **The engine has the last word.** The accepted files are written in lane B and the four suites that load them run headless (`test_garage_earned_routes`, `test_founder_origins`, `test_garage_story_closure`, `audit_founder_openings`). A timeout is reported as a timeout, never a pass.

### What the critic caught in the live run (XAL-229, verdict ACCEPT, 7 LOW)

- **Template repetition.** All six founder openings carry the same "repair-shop rumors of a coin-operated computer game on a television screen" sentence, and five of six end on the same supporter-says-something-about-the-garage beat. Read one at a time they work; read together they read as a template. Left in: a rewrite is a content decision, not a wording fix.
- **A period term the research never confirmed.** "Video gaming, they're calling this new idea" follows the designer's wording, but the research neither supports nor rules out the term in November 1971. Kept, flagged.
- **Pay is arithmetic, not tuning.** Every brief pays 3,000 cents per unit of work; one 14-work brief pays 3.5 weeks of the decided $120 overhead. Whether that is "challenging but doable" depends on numbers outside the content (platform kit, tax, skill rates). Flagged as the designer's tuning call.
- **Thin but honest grounding.** Two briefs rest on medium-confidence passages; the briefs avoid the traps the research named (no generic game-publisher jobs, no video-cabinet maintenance before cabinets exist).
- **Unverifiable from the excerpt.** Supporter names and relationships match the writer's claim but could not be checked against the full founder file from the critic's seat; and whether a founder opening is shown *instead of* or *after* the generic opening changes whether the paid-jobs hook survives — a question for the loader, answered by the load stage.
- The voice check passed: "dry, concrete, lightly rebellious, one joke per paragraph, no exaggerated slang"; no library anywhere; the first-cabinet beat is cut as decided.

### What the deterministic validator caught, before the critic ever saw it

The writer's first save failed 11 checks — in fact its JSON had raw line breaks inside strings and would not parse, so every field read as missing. The pipeline sent the list back; the writer resaved. On the overnight run the resaved document *still* carried raw line breaks (valid-looking, not valid JSON), and the reader treated "won't parse" as "not written yet" — a 40-minute stall. The fix shipped in `cf6ddc2`: that one flaw is repaired on read (paragraph breaks preserved) and any other unparseable output is reported to the agent as a correction. The resumed run read the same document in 21 seconds.

### Research grounding (XAL-227)

Six kinds of paid work plausible from 1 November 1971 (radio/TV repair assistance, electronics assembly, local contract programming, commissioned hobbyist articles, client instructions/diagrams, non-video coin-op maintenance), each with a date, prerequisites and a cited source: the accepted XAL-209 matrix, The Strong's Computer Space history (October 1971 MOA show), ACMI, Forrest Mims's workshop biography, the 1963 Occupational Outlook Handbook. Anachronisms listed and avoided: Pong (1972), Home Pong (1975), the Atari 2600 (1977).

## The game's voice

From `opening_origin.json`: "First-person founder journal; lightly rebellious 1971 tech optimism, without exaggerated period slang." Humorous, concrete, short. The critic's `voice_check` records the two lines it tested.

## Decisions the designer made for this run (`crew/decisions.json`)

Posted on the studio hub and answered by Zach: garage overhead (Table F4 $70/week vs the checkout's $420), crisis work vs ordinary work, the first-cabinet story beat (cut or keyed to the 1972 venue notice), and whether every founder profile is rewritten. The run records them in `crew_result.json`.

## Run it

```
cd assignments/04-content-pipeline/crew
npm test                              # self-contained (pinned sources in test/fixture-source); six mock scenarios: happy path, validator feedback, raw-newline repair, REVISE loop, REVISE×2, load failure
cp decisions.example.json decisions.json   # then edit to Zach's answers
EOG_CHECKOUT=<game checkout> node eog_content_pipeline.mjs       # live, against localhost:3100 (needs the game repo + Paperclip)
node eog_content_pipeline.mjs --resume    # after an interruption
```

Node 18+, no packages, no keys. The mock suite writes to `test/mock-output/`; a live run writes to `output/` (`EOG_OUT` overrides). Outputs: `output/retrieval.json`, `output/files/*.json`, `output/SHA256SUMS.txt`, `output/crew_result.json`, `output/run_log.json`.

## Limits, honestly

- The validator checks pay against rent scale and ranges; it does not simulate the economy. Whether the first payout lands before the first rent debit is a game-engine question handled by the economy design (XAL-202) and the suites, not by this script.
- The load stage proves the files load and reports the four suites exactly; it does not merge. In the live run it reported red and withheld approval (see the table above). It does not yet run the same suites on `main` for a baseline, which is why the cause of the red is recorded as unproven rather than guessed.
- Historical plausibility comes from the Historical Researcher's cited sources; wages are game-scale, not historical.
