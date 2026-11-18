# Evolution of Gaming — Story Letter Enforcer (ELVTR Assignment #6)

**Status: built, tested, and run live five times on the real game data with no human inside the loop. The final run (`evidence/20261118T0722`) accepted all five letters after the game's owner made the one rubric call that was his (below); the three rewritten letters went into the game through the studio's review and merge gate and are on `main` (merge receipt `evidence/merges/2026-11-18-xal-292.json` in the game repo). The receipts of every run are in `evidence/`.**

**Game:** Evolution of Gaming (EOG), a Godot 4.5.2 studio-management game. You found a one-person studio in your uncle Steve's garage on 1 November 1971 and grow it through the real history of the industry, where every real company and product has a fictional stand-in.

**What the loop fixes:** the game's opening story letters (Nell Hart of *The Circuit Courier*, Mara Bell of the Lantern venue, Eli Torres of Juniper Circuit). They were written when the game opened in January 1972. The game now opens in November 1971 and the founder spends two months on paid work before any platform can be bought, so letters such as "A little paid work" (offering paid work as a new idea on 5 January) and "How did the first week go?" (two months in) no longer fit.

## The loop: Generator → Evaluator → Refiner, no human inside it

| Step | File | What it does |
|---|---|---|
| Ground truth | `loop/game.mjs` | reads the game checkout: the scenes and cast, the news timeline, Alex's founder profile, the platform catalogue and the paid-work briefs. Every source file is hashed into the receipt. |
| Generator | `loop/loop.mjs` | rewrites one letter, given the speaker's voice from the cast list, what the player has lived through by the letter's date, and what each reply really does in the game |
| Evaluator | `loop/evaluate.mjs` + `loop/rubric.json` | scores ten rules 0–10, each with a reason; weighted total out of 100. Six are scored by code against the game's own data, four by the model against written anchors. |
| Refiner | `loop/loop.mjs` | gets the rules scored under `fix_below` with their reasons and the rule text, plus the same ground truth as the Generator, fixes those, keeps the rest |

The loop repeats Evaluate → Refine until the total reaches the threshold (85) with no rule under `fix_below` (8 for runs 1–4, 7 for the final run; see below), or four rounds pass. A letter whose current text already passes is kept word for word. Accepted letters can be written straight into the game's `source/data/story_studio_scenes.json` with `--write`; the game's wiring (ids, speaker, trigger dates, what each reply writes) is locked, so a letter that fits the rubric loads as the game expects.

## Why the rules are this game's and no other's

The rubric (`loop/rubric.json`) names its source for every rule. Six rules are checked by code against files the game loads:

- **Stand-in names.** The banned list is built from the timeline's own event ids: each id is the real event (`pong`, `odyssey`, `computer_space`) and its text uses the stand-in (Rally Table, Magnalume, Orbital Duel).
- **Chronology.** Each stand-in name may appear only on or after its first date in the game's news timeline (Rally Table: 29 November 1972).
- **Facts.** The uncle is Steve (decision 12 Nov), Mara's venue is Lantern, Nell writes for *The Circuit Courier*.
- **Period words, lengths, wiring.** No words the period lacked; lengths that fit the phone letter card; wiring identical to what the game's code reads.

The four model rules carry the game's specifics in the prompt: the speaker's voice line from the cast list, Alex's opening as the game shows it, the jobs open by the letter's date, when the letter arrives in plain words, and what each reply writes. Each has anchors for what a 10, an 8 and a 5 look like.

## Run it

```
cd loop
npm test                                    # 13 checks on the game's real data, scripted model, no key
node loop.mjs --root C:\eog\a4              # rewrite the five opening letters, receipts in ../evidence/<run>
node loop.mjs --root C:\eog\a4 --write      # also write accepted letters into the game
```

The model is reached one of two ways (`--via api|cli`): the Messages API with `ANTHROPIC_API_KEY`, or the installed Claude Code command in print mode (`claude -p`, one fresh tool-less single-turn process per call), which runs on a Claude subscription with no API key. All five live runs below used the CLI route after the studio's API key hit its spend limit; the loop code is the same either way.

Cost, worked out before running: five letters, up to four rounds of evaluation plus the original's score, at most about 45 calls. Through the CLI each call carries about 15,000 tokens of fixed context, so a full run is roughly 450,000–770,000 tokens in and 13,000–24,000 out (the receipts record the actual counts: 769k/24k, 753k/24k, 551k/14k, 445k/13k, and 232k/5k for the final run, which needed only 13 calls). Through the API it would be about a fifth of that.

## The live runs, and what each one taught

Same five letters, same game data (`architect94/evolution-of-gaming` main at 690ed47 for runs 1–4, 9de4c10 for run 5), model `claude-sonnet-5-5`, threshold 85, `fix_below` 8 for runs 1–4 and 7 for run 5. The receipts hold every round's letter, every score and every reason.

| Run (receipts folder) | Accepted | What changed before it | What it showed |
|---|---|---|---|
| 1 · `evidence/20261118T0342` | 0 / 5 | — | Scores hovered 83–91 but `voice` and `fits_the_moment` stayed at 6–7 whatever the Refiner did, and some rounds got worse (91 → 84). Reading the receipts: the Refiner was given only the flagged rule ids and reasons, not the speaker's voice, the moment or the wiring, so it guessed and invented ("I remember you chose to keep yours small", a scope decision the game never recorded). |
| 2 · `evidence/20261118T0347` | 2 / 5 | the Refiner gets the same ground truth as the Generator (speaker, moment, wiring, the flagged rules' full text) and is told to invent nothing | Nell's notebook letter 93, Mara's cabinet letter 93. The other three plateaued at 85–88. Two causes in the reasons: the brief exposed the trigger's internal name `first_week_settled`, which the Evaluator read as "the first week" and marked honest letters down for; and the Evaluator, told to "quote the words at fault", always found one more, so `voice` capped at 7. |
| 3 · `evidence/20261118T0357` | 4 / 5 | anchors in the rubric for each model rule (what a 10, an 8 and a 5 look like; 8 is the normal score for a letter that fits); the brief says when a letter arrives in words, never by trigger name | Mara's paid-work letter accepted in one round at 92, Eli's release note at 92. Nell's accounts letter reached 90–91 every round and stopped only on `voice` 7 ("short and a little generic … falls just under the anchor"). |
| 4 · `evidence/20261118T0409` | 3 / 5 | a letter whose current text already passes is kept word for word, so the loop enforces rather than rewrites | The two letters that already fit were kept unchanged (93, 92). Mara's paid-work letter accepted at 92. Nell's accounts letter (91) and Eli's release note (92) each stopped on `voice` 7 by one point, with their best round recorded. |
| 5 · `evidence/20261118T0722` (final) | 5 / 5 | `fix_below` 7, by Zach's call (below); no code change | Two letters kept word for word (90, 91). Mara's paid-work letter 87 → 92 in one round, Nell's accounts letter 80 → 91 in one round ("Two months in the garage" replaces "How did the first week go?"), Eli's release note 88 → 91 in two rounds. 13 model calls. The three rewritten letters were written into the game with `--write`; the wiring diff is empty. |

Two things the runs make plain. First, the Refiner only converges when it is briefed as well as the Generator: give it the rule ids alone and it drifts. Second, the Evaluator is noisy at the 7/8 boundary on the softest rule (`voice`): the same letter can score 90 one round and 88 the next with the total unchanged in substance. Scores and reasons, not pass/fail, are what let that be seen.

## The rubric decision (Zach's)

After run 4, two letters scored 91–92 overall and were not accepted only because one rule sat at 7, one under `fix_below`. The rubric file is Zach's, and the two honest settings were put to him as a decision record (`records/decisions/2026-11-18-sounds-outside-tap-and-letter-rubric.md` in the game repo):

- keep `fix_below` 8: strict, a letter must have no soft spot; the two letters stay out and the originals stay in the game, one of which ("How did the first week go?") contradicts the opening date; or
- set `fix_below` 7: a 7 is "a small quibble" on the scale, a 5 is "a player would notice"; the two letters go in.

He chose 7 (17 Nov 2026). The rubric file records the call in its `about` line; run 5 used it, and `--write` put the accepted letters into the game on branch `task/story-letters`, which goes through the studio's review and merge gate like any other change. The loop's code did not change between runs 4 and 5.

## What the studio's review caught that the rubric did not

The branch went to an independent reviewer like any other change, and the reviewer returned REVISE on four points the rubric cannot see, because they are about the game's other data and code rather than the letter itself:

- Eli's note said "your uncle's garage" — true for Alex, the one founder the game now offers, but the data still carries 24 older founder profiles whose garage belongs to a brother, sister, friend or colleague, and the letter code does no templating. A rubric rule checks the uncle's name is Steve; it does not check that the letter should name an uncle at all.
- Mara's 5 January letter opened with her cast-list introduction line verbatim and re-announced the cabinet room her 3 January letter had already announced. The Evaluator scored each letter alone; nothing scores the sequence.
- The game rewrites Mara's and Eli's letters for very late first releases by string replacement ("Mara" → "The Lantern liaison"), and the new bodies would have broken those replacements.
- Nell asked "what has the radio and odd-job work paid", which presumes the player took paid work.

All four were fixed as text (the integrator, by hand, in one commit), the wiring stayed byte-identical, and a delta review accepted. The lesson for the loop is concrete: the next rubric needs a rule scored against the *other* letters the player has already received and one against the game's post-processing of letter text; both can be code rules.

## What was done by hand

- Claude drafted the rubric from the game's data and decisions; Zach reviews and edits it. The one setting he changed was `fix_below` (8 → 7), as a recorded decision.
- Claude read the receipts between runs and changed the loop's code (the Refiner's brief, the anchors, the arrival wording, the keep-when-fitting rule). No one edited a letter, a score or a reason inside a run.
- The letters the loop wrote are shown to Zach beside the current ones before anything is written into the game.
- After the final run, four passages were edited by hand to fix the review findings above; the receipts in `evidence/20261118T0722` keep the loop's own text unchanged, and the game repo's history shows the edit as its own commit.

## Tests

`npm test` runs 13 checks against fixture copies of the game's data with a scripted model: graded (not pass/fail) scores with reasons; a real name, a too-early stand-in, a modern word and the wrong uncle are each caught by code; a wiring change is caught; the loop refines without a human, tells the Refiner exactly what failed, accepts above threshold, and leaves the wiring byte-identical.
