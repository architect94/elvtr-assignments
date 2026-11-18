# Evolution of Gaming — Story Letter Enforcer (ELVTR Assignment #6)

**Status: built and tested on the real game data with a scripted model. The live run is still to come; this README is completed from its receipts.**

**Game:** Evolution of Gaming (EOG), a Godot 4.5.2 studio-management game. You found a one-person studio in your uncle Steve's garage on 1 November 1971 and grow it through the real history of the industry, where every real company and product has a fictional stand-in.

**What the loop fixes:** the game's opening story letters (Nell Hart of *The Circuit Courier*, Mara Bell of the Lantern venue, Eli Torres of Juniper Circuit). They were written when the game opened in January 1972. The game now opens in November 1971 and the founder spends two months on paid work before any platform can be bought, so letters such as "A little paid work" (offering paid work as a new idea on 5 January) and "How did the first week go?" (two months in) no longer fit.

## The loop: Generator → Evaluator → Refiner, no human inside it

| Step | File | What it does |
|---|---|---|
| Ground truth | `loop/game.mjs` | reads the game checkout: the scenes and cast, the news timeline, Alex's founder profile, the platform catalogue and the paid-work briefs. Every source file is hashed into the receipt. |
| Generator | `loop/loop.mjs` | rewrites one letter, given the speaker's voice from the cast list, what the player has lived through by the letter's date, and what each reply really does in the game |
| Evaluator | `loop/evaluate.mjs` + `loop/rubric.json` | scores ten rules 0–10, each with a reason; weighted total out of 100. Six are scored by code against the game's own data, four by the model. |
| Refiner | `loop/loop.mjs` | gets only the rules scored under 8 and their reasons, fixes those, keeps the rest |

The loop repeats Evaluate → Refine until the total reaches the threshold (85) with no rule under 8, or four rounds pass. Accepted letters can be written straight into the game's `source/data/story_studio_scenes.json`; the game's wiring (ids, speaker, trigger dates, what each reply writes) is locked, so a letter that fits the rubric loads as the game expects.

## Why the rules are this game's and no other's

The rubric (`loop/rubric.json`) names its source for every rule. Six rules are checked by code against files the game loads:

- **Stand-in names.** The banned list is built from the timeline's own event ids: each id is the real event (`pong`, `odyssey`, `computer_space`) and its text uses the stand-in (Rally Table, Magnalume, Orbital Duel).
- **Chronology.** Each stand-in name may appear only on or after its first date in the game's news timeline (Rally Table: 29 November 1972).
- **Facts.** The uncle is Steve (decision 12 Nov), Mara's venue is Lantern, Nell writes for *The Circuit Courier*.
- **Period words, lengths, wiring.** No words the period lacked; lengths that fit the phone letter card; wiring identical to what the game's code reads.

The four model rules carry the game's specifics in the prompt: the speaker's voice line from the cast list, Alex's opening as the game shows it, the jobs open by the letter's date, and what each reply writes.

## Run it

```
cd loop
npm test                                    # 13 checks on the game's real data, scripted model, no key
$env:ANTHROPIC_API_KEY = Read-Host "key"
node loop.mjs --root C:\eog\a4              # rewrite the five opening letters, receipts in ../evidence/<run>
node loop.mjs --root C:\eog\a4 --write      # also write accepted letters into the game
```

Price, worked out before running: five letters, up to four rounds of evaluation plus the original's score, about 3,500 tokens in and 500 out per call, at most about 45 calls: roughly 160,000 tokens in and 22,000 out, about $0.80 at Sonnet prices. The receipt records the actual count.

## TO WRITE AFTER THE LIVE RUN
- Each letter's score before, the round it was accepted on, and what the Refiner fixed.
- Any letter not accepted, and why.
- Whether the accepted letters loaded in the game (the game's suites on the branch).
- What was done by hand: who wrote the rubric (Claude drafted it; Zach reviewed and edited it).
