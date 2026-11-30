# Evolution of Gaming — Pipeline Audit and Cost Analysis (long form)

ELVTR Assignment #7 · Zach Sutterfield · 29 November 2026

The [README](README.md) is the one-page version the rubric asks for. This document is the long form the template's ">20 page" header suggests. It carries every answer in full, the evidence behind each number, and what the numbers do *not* prove. Section numbers match the README.

---

## 0. What the game is and what this pipeline is for

**Evolution of Gaming (EOG)** is a studio-management game in Godot 4.5.2. It opens on 1 November 1971, before the first commercial video game. You found a one-person studio in your uncle Steve's garage, take repair and instruction jobs to survive November and December, buy your first platform when one exists in January 1972, and make games through the real history of the industry. Every real company and product has a fictional stand-in. The first chapter ends when the studio can afford to move out of the garage. The game ships on the web, Windows and Android.

I don't hand-make the game's assets one by one. I run a studio of AI agents around me:

| Agent | Model / tool | Role in this run |
|---|---|---|
| **Claude** | Anthropic Claude, Claude Code on the web | Writes the briefs for the art agent, reads its output, wires it into the game, runs the engine tests, cuts the builds, keeps the records |
| **Astra** | OpenAI ChatGPT (Codex) on my desktop PC | Paints and animates: storyboards, layered art, the Godot art scene and its shaders |
| **Fresh reviewer agents** | Claude subagents with no memory of the work | Review a change before it goes into the game; nothing above LOW severity merges |
| **Me** | — | Direction by voice, every taste call, approve or reject each pass |

Assignments 3 to 6 each built one piece of this: a crew, a content pipeline grounded in the GDD, a coding agent, and a style enforcer. Assignment 7 asks for the whole pipeline running on one real asset, with its cost. The asset I chose is the one in flight this week: **the game's opening title screen**. It's the first 30 seconds a player sees. The class taught that those seconds decide whether a player stays, so it's the asset most worth getting right.

---

## 1. Pipeline production and functionality

### 1.1 The flow, stage by stage

```
 ┌───────────────┐   voice notes   ┌─────────────────┐   art brief   ┌──────────────────────┐
 │ Zach (design) │ ──────────────▶ │ Claude (brief)  │ ────────────▶ │ Astra (storyboard N) │
 └───────────────┘                 └─────────────────┘               └──────────┬───────────┘
        ▲                                                                       │ board + motion proof
        │ approve / redirect                                                    ▼
        └────────────────────────────────────── review pass N ◀────────────────┘
                                   (loop: 9 storyboard passes, 5 motion proofs)

 approved board ─▶ Astra builds living_title_art.tscn (31 layers, 4 shaders, route JSON) + CLAUDE_HANDOFF.md
               ─▶ Claude: title_scene.gd mounts the scene, drives its clock, wires skip / buttons / reduced motion
               ─▶ targeted engine tests (test_title_scene 18/0, test_quit_button 4/0)
               ─▶ export: web + Windows + Android ─▶ itch.io (playable link) and the Downloads repo
```

**Stage 1: direction.** I describe what I want out loud. The transcription comes in as plain messages. A real example, from the morning of 28 Nov, after Astra's first board:

> "the window to the outside should be a background layer with a 1970s theme scene depicting the outside of an arcade lounge. the rainbow, i like it moving from behind the scene and around the menus … it needs to remain alive as you choose an option."

**Stage 2: brief.** Claude turns that into a brief Astra can act on. It covers what to keep (the game's own buttons and font, the shipped lounge), what to change, the canvas size, the layer split, and what proof to return. Briefs name files and coordinates, not adjectives.

**Stage 3: generation, looped.** Astra returns a storyboard (a still board of the sequence) and, from pass 4 on, a short motion proof rendered in Godot. I review it and say what's wrong. The loop ran 9 storyboard passes. The full commit log is in [`evidence/title-run-2026-11-29/astra_commits.txt`](evidence/title-run-2026-11-29/astra_commits.txt).

| Pass | Commit | What changed, in my words at the time |
|---|---|---|
| 1 | `985f889e` 28 Nov 11:11 | First board. Astra changed the room almost completely; most of it was "far off from the EOG style." |
| 2 | `0686529a` 11:58 | Back on the shipped lounge and the game's own menu |
| 3 | `720bda1e` 12:32 | The room split into animation layers |
| 4 | `8244bee6` 13:21 | The ribbon travels; trade prints replace abstract art; window light registered |
| 5 | `aba07d62` 14:03 | Circular ribbon around the title; clean crossings of the paper seam |
| 6 | `88494d4b` 21:00 | Ribbon enters behind the title's "E", loops, exits low toward the desk |
| 7 | `be1d8985` 29 Nov 13:11 | All three loops matched; exit tucked behind the painted floor |
| 8 | `b8389ea9` 13:20 | One circle each at the title, Play, and lower-left About |
| 9 | `a8c66306` 13:32 | **Approved:** a wider ribbon descending the cream page with two circular turns |
| Build | `283d8921` 14:01 | The approved title animated as a Godot scene; desk grounded; handoff to Claude |
| Polish | `ec0286f6`, `76a521de` 14:16 / 14:32 | Desk inside the painted edge; Oliver settled on the organizer lid |
| Live run (recorded) | `19d22268` 29 Nov evening | Oliver fix brief: head no longer separates at the shoulder, breathing stays in the body, tail sways, head turns. Claude pulled it, ran the title test, built all three platforms; the fix plays in the web build at the end of the video |

The recorded run is the pipeline video. [`oliver_fix_in_engine.jpg`](evidence/title-run-2026-11-29/oliver_fix_in_engine.jpg) shows Oliver captured from the engine at 12 points across his 36-second cycle after that fix: no seam at the neck, the head turns, the tail moves.

**Stage 4: engine scene.** Astra's final delivery isn't a picture. It's a scene the engine runs: `living_title_art.tscn`, 31 sprite layers from 29 painted textures, 4 shaders (ribbon, wash, breeze, beam-masked dust), and `rainbow_motion.json`, the one file that defines the ribbon's route. Its script exposes two calls: `set_wash(0..1)` and `set_art_time(seconds)`.

**Stage 5: integration.** Claude replaced the old title's drawing path (a flat painting, five hand-coded ribbons, a wind shader and a separate cat sprite) with one instance of Astra's scene. Claude also wired the entrance timing from Astra's plan:

| Time | What the player sees |
|---|---|
| 0–0.4 s | cream paper |
| 0.4–1.8 s | the room washes in from the torn edge |
| from 1.6 s | the ribbon enters at the top of the cream side |
| 1.9–2.4 s | "Evolution of Gaming" pops in (Astra's lettering) |
| 2.5–4.0 s | the game's own buttons pop in one by one |

A tap or key skips to the finished title, and that tap is consumed, so it can't also press Play underneath. The art clock carries across Options and back, so the ribbon never jumps. Reduced motion shows Astra's chosen still pose. Her review media (storyboards, videos) stay out of the exported game.

**Stage 6: proof and ship.** Targeted engine tests, then a web, Windows and Android export, published to itch.io (the playable link) and to my public Downloads repo for friends on Discord.

### 1.2 What the pipeline produced, present in the playable build

| Output | File(s) in the game repo | In the build? |
|---|---|---|
| Layered, animated title room (back wall, mid furniture, desk, plants, curtains, five screens, lamp, dust, sun patch) | `source/assets/opening/title/*.png`, `living_title_art.tscn` | yes |
| Window street life (arcade sign, a passing car, falling leaves) | `window_outside.png`, `arcade_sign_states.png`, `street_*.png` | yes |
| Oliver the cat, 9-cell idle sheet | `oliver_sheet.png`, `oliver_perch_shadow.png` | yes |
| The one ribbon and its route | `ribbon_ink.png`, `ribbon_pass.gdshader`, `rainbow_motion.json` | yes |
| Title lettering (1970s groovy option A) | `title_evolution.png`, `title_of.png`, `title_gaming.png` | yes |
| The code that plays it | `source/scripts/title_scene.gd` (rewritten), `source/scripts/opening_ui.gd` | yes |
| Test | `source/tests/test_title_scene.gd`: 18 checks | runs from source |
| Review media: 9 storyboards, 5 motion proofs, preview, comparisons | same folder | **excluded** from exports |

Evidence: [`in_game_entrance_1440x810.jpg`](evidence/title-run-2026-11-29/in_game_entrance_1440x810.jpg) shows the real entrance captured from the engine at 0.2, 1.0, 1.7, 2.2, 2.8, 3.4 and 5.0 seconds, plus the Options screen with the same art behind it. [`astra_scene_preview.mp4`](evidence/title-run-2026-11-29/astra_scene_preview.mp4) is Astra's own Godot capture. [`storyboard_pass1.jpg`](evidence/title-run-2026-11-29/storyboard_pass1.jpg) and [`storyboard_pass9_approved.jpg`](evidence/title-run-2026-11-29/storyboard_pass9_approved.jpg) are the first and approved boards.

### 1.3 What's automated and what isn't

Automated end to end:
- **Art to engine.** The game loads Astra's scene by path and calls only two functions. Repainting a layer, retiming a cat cell or rerouting the ribbon in `rainbow_motion.json` reaches the game with no code change and no scene edit on my side.
- **Engine to proof.** The title test builds the real main scene headless, plays the entrance, taps through it and checks the result. It counts one art scene, one ribbon and one Oliver, which guards against the old title drawing alongside the new one.
- **Proof to builds.** One script exports all three platforms from a commit.

Still manual:
1. **My review of each pass.** This is the point of the pipeline: taste is my job. But each pass waited for me, and that waiting was most of the 27 hours.
2. **Relaying between agents.** Claude and Astra don't talk directly. I carry Claude's brief to Astra and Astra's handoff back. Astra runs on my desktop PC under ChatGPT; Claude runs in Anthropic's cloud.
3. **Uploading to itch.io and signing a release build.** Both need my accounts and keys, which agents don't hold.

### 1.4 What it would take to remove them

| Manual step | What would remove it | Cost / risk |
|---|---|---|
| Review of every pass | A written style contract (palette, line weight, what stays fixed, canvas, layer list) checked by a reviewer agent before I see the pass. I'd see only passes that pass the contract. | One evening to write the contract. Risk: the contract can't capture taste, so I'd still review, just fewer passes. |
| Relaying between agents | Both agents read and write one message board. My studio hub (xalorin.studio/hub) already stamps agent posts. It needs a ChatGPT-side reader. | Medium. The hub API exists; the ChatGPT side doesn't. |
| itch.io upload | itch's `butler` CLI in the build script, with the key stored on my machine only. | Small. |
| Release signing | A release preset that uses my keystore on my laptop. Never in the cloud. | Small, and it stays on my machine by choice. |

---

## 2. Architectural reflection

### 2.1 The decision I'd change: start from a locked scene and layer contract

Astra's first board (pass 1) repainted the lounge in a new style: different furniture, a different light, a room that wasn't the game's. It took two passes to get back to the shipped room. The brief described an idea ("an opening video"), not an object ("this canvas, these layers, these fixed things").

**The alternative:** hand the art agent, before pass 1:
1. the shipped room, already split into the layers the engine will animate;
2. a one-page constraints file: canvas 1672 × 941; the game's buttons, font and build line stay; the style references; what may change and what may not;
3. the engine contract up front: "deliver a scene with `set_wash()` and `set_art_time()`, the game drives the clock."

From pass 2 on I did exactly this, and the passes converged: every later pass changed one thing. The two wasted passes cost about 1.5 hours of agent time and two rounds of my review.

### 2.2 The second decision: gate every change on the whole test suite

I'd built the studio's merge rules to run every engine test (155 suites, about 39,000 checks) on every change. Early on, when the game broke often, that was right. By this week it was the slowest part of the pipeline, and it burned model usage just to watch tests. I changed it mid-project. That change is section 4.

### 2.3 What I would keep

- **Engine-native handoff.** Asking the art agent for a scene the engine runs, not pictures for an engineer to rebuild, is what made integration take minutes. The game drives the clock; the art owns the art.
- **Fresh reviewers.** On 29 Nov a fresh reviewer caught a real bug in a small rename: renaming the text "Core play" in a frozen old copy of the rules would have broken two replay tests. The builder (Claude) had missed it. Reviews cost tokens (section 3.3), but they find what the builder can't see.
- **Receipts.** Every number in this audit comes from a file in a repo: commit logs, test result files, build logs. I can check them, and so can a grader.

---

## 3. Cost analysis of the real run

### 3.1 How the run is billed

Every tool in this run is a **flat monthly subscription**, so the run has no per-call API bill:

| Tool | Plan | Monthly price | Share of this run |
|---|---|---|---|
| ChatGPT (Astra) | ChatGPT Pro | $200 | storyboards, art, the Godot scene, Oliver fixes |
| Claude (Claude Code, reviewers) | Claude Max | $100 | the integration, tests, builds and reviews |
| Suno (the game's music) | Pro | $10 | not used in this run |
| Godot 4.5.2 | open source | $0 | — |
| itch.io hosting | free | $0 | — |

**Total actual cost of the run = ($200 + $100) × (27 h ÷ 720 h a month) = $11.25.** Neither plan went over its included usage. The whole studio's tool bill is $310 a month.

That figure is the honest prorated cost. The real constraint is **usage caps**, not dollars. On 28 Nov a reviewer agent stopped mid-review with "You've hit your Fable limit · resets Nov 30, 4 am". I switched the session to Claude Opus 5.5 and re-ran the review. A cap like that costs time, not money, and on a deadline day time is the scarcer of the two.

### 3.2 The most expensive step

**Storyboard iteration, about $10 of the $11.25.** Nine passes produced one approved board. Each pass is an agent generation plus my review plus a relay. By commit timestamps, the loop ran from 11:11 on 28 Nov to 13:32 on 29 Nov. The engine build of the approved scene took 29 minutes (13:32 → 14:01). Claude's integration, from the handoff to a passing test, took about an hour. So iteration is about 90% of the run's length, and the reason is section 2.1.

### 3.3 Measured token use on the Claude side

The Claude side reports exact tokens for its review agents. Fresh reviews on 28–29 Nov:

| Review | Tokens | Tool calls | Time |
|---|---|---|---|
| XAL-324 (buttons and window fit), round 1 | 215,088 | 46 | 8 min 43 s |
| XAL-325 (labels), round 1 | 96,225 | 14 | 2 min 8 s |
| XAL-325 round 2 (found the replay bug) | 98,774 | 14 | 1 min 54 s |
| XAL-325 round 3 | 98,912 | 18 | 1 min 37 s |

A focused review of a small change costs about 100,000 tokens. A review of a nine-file UI change costs about 215,000. I put that next to section 4's measurement.

### 3.4 Is it sustainable for a solo developer?

**Yes, on flat plans, with discipline about what the agents spend usage on.**
- Money: two subscriptions run the whole studio. There's no artist's invoice and no per-image fee.
- Usage: this week showed the limit is the model's allowance. A workflow that spends it on repeat work (full test runs, re-reviews of unchanged code) can stall a day. Section 4 is the fix I made.
- Time: the expensive resource is *my* review attention. The pipeline should spend agent time to save mine (a style contract filtering passes), not the other way round.

---

## 4. Mid-project cost-reduction change, before and after (measured)

### 4.1 Before

Every change to the game, however small, ran **all 155 engine test suites** before it could merge, and a reviewer read the whole diff. On 28–29 Nov the full suite was started six times. Measured from the result files of the runs that finished:

| Full run | Suites | Checks | Test time (sum) |
|---|---|---|---|
| e2cca74a (buttons, first version) | 155 | 39,443 | 22.9 min |
| 0bb2eb51 (buttons, final) | 155 | 39,470 | 23.0 min |
| 5e915e98 (stopped part-way for a new change) | 86 | 22,170 | 17.8 min |

The other three were stopped part-way when a review found something to fix. The agent's session spent usage watching and reading every one. As I said at the time, the test runs "spent like a whole day's worth of usage."

### 4.2 The change (29 Nov, 13:33)

New rule, written into my standing preferences: **test only what was changed, check it didn't affect anything else, and run the full pass only before a build when needed.** Code nobody touched is known from its last run.

At the same time I deleted code and tests that only existed for old save files (every version of the game starts fresh, so they protected nothing): ten suites, five recorded fixtures, two rules engines. Later the same afternoon the cleanup of the old garage removed nine review-only suites. The required release list went from **54 to 48** suites.

### 4.3 After (measured)

The garage cleanup on 29 Nov touched the room, the title menu, game creation and the people panel. It was checked with the **11 suites that cover those**:

| | Before (full pass per change) | After (targeted per change) | Change |
|---|---|---|---|
| Suites run | 155 | 11 | −93% |
| Checks | ~39,470 | 1,301 | −97% |
| Test time | 23.0 min | 1.2 min | **−95%** |
| Result | green | green (0 failures) | same answer for the changed code |

Times are summed engine time, taken from the same suites' result files in the 0bb2eb51 full run, so the comparison is like for like. The living title change used two suites (22 checks, under a minute).

### 4.4 What the change costs, and how I contain it

Targeted testing can miss an effect on code nobody touched. Two guards:
1. **A load check over every script** after any deletion. Godot loads every script and test in the project once. On 29 Nov it caught a capture tool that still pointed at a deleted test, and a script that was already broken before that day.
2. **A full pass before a build when needed**, plus my own play of every build.

The token side follows the same shape. A full test run means the agent reads 155 results; a targeted run means it reads 11.

---

## 5. Evidence index

| File | What it shows |
|---|---|
| `evidence/title-run-2026-11-29/astra_commits.txt` | Every commit of the run, with time and message |
| `evidence/title-run-2026-11-29/storyboard_pass1.jpg` | Pass 1, the board that left the game's style |
| `evidence/title-run-2026-11-29/storyboard_pass9_approved.jpg` | The approved board |
| `evidence/title-run-2026-11-29/astra_final_still.jpg` | Astra's native capture of the final scene |
| `evidence/title-run-2026-11-29/astra_scene_preview.mp4` | Astra's Godot capture: 4 s entrance plus one 18 s ribbon cycle |
| `evidence/title-run-2026-11-29/in_game_entrance_1440x810.jpg` | The entrance inside the real game, 7 moments, plus Options |
| Game repo, branch `task/living-title`, commit `09268931` | The integration: `title_scene.gd`, `opening_ui.gd`, test, export rules |
| Game repo, `evidence/regression/2026-11-28-text-buttons-full/` | The 155-suite full run used as "before" (39,470 checks, 0 failures) |
| Game repo, `records/decisions/2026-11-29-no-old-saves-direct-push.md` | The decision that removed the old-save code and tests |
| Pipeline run video | [Google Drive](https://drive.google.com/file/d/1BqZXSNqZLXW5O4yc9v5sZl-Nmqk9QyUP/view?usp=sharing) (13½ min, trimmed from 38 min) |

## 6. What this audit doesn't prove

- **Dollar figures** are prorated subscription costs. My plans don't report per-run spend for Astra's side, so her share is an estimate from hours, not a meter reading.
- **Astra's token use** isn't visible from her tool. Only the Claude side reports tokens.
- **Device checks** of the new title on a phone (frame pacing, safe areas) are my playtest, not an automated check.
- The 95% figure is **test time per change**. It doesn't claim the targeted set catches everything the full set would. Section 4.4 says how that risk is contained.
