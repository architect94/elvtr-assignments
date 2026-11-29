# Evolution of Gaming — Complete AI Dev Pipeline (ELVTR Assignment #7)

**Student:** Zach Sutterfield · **Game:** Evolution of Gaming · **Engine:** Godot 4.5.2 (web, Windows, Android)

**Play it:** **[xalorin.itch.io/evolution-of-gaming](https://xalorin.itch.io/evolution-of-gaming)** *(FILL IN after upload)*. It runs in the browser. Press **Play**, name your studio, and take the first paid job from the garage card. No install, no account.

**Pipeline run video:** *(FILL IN: link)* · **Full audit (long form):** [AUDIT.md](AUDIT.md) · **Evidence:** [evidence/title-run-2026-11-29/](evidence/title-run-2026-11-29/)

## The pipeline

Evolution of Gaming is a studio-management game that opens on 1 November 1971, in a garage borrowed from your uncle Steve, before the first commercial video game. The pipeline shown here made the game's **living title screen**, start to finish:

```
Zach's direction (voice notes) → Claude writes the art brief → Astra (ChatGPT) paints a storyboard pass
   → Zach reviews → … 9 passes … → Astra builds a layered Godot art scene + handoff
   → Claude wires it into the game → targeted engine tests → build → itch.io / Downloads
```

- **Run:** 28 Nov 11:11 → 29 Nov 14:32, 12 commits on `astra/title-opening`, 9 storyboard passes, 5 motion proofs. The output is one Godot scene, `living_title_art.tscn`, with 31 sprite layers drawn from 29 painted textures, 4 shaders and a ribbon route file.
- **Into the engine:** the game's title instantiates that scene (`source/scripts/title_scene.gd`) and drives only its clock. Astra can repaint a layer or move the ribbon (`rainbow_motion.json`) and the game picks it up with no code change. Integration commit `09268931` on `task/living-title` in `architect94/evolution-of-gaming`.
- **Proof it works in game:** [in_game_entrance_1440x810.jpg](evidence/title-run-2026-11-29/in_game_entrance_1440x810.jpg), seven moments of the real entrance captured from the engine. `test_title_scene`: 18 checks, 0 failures. Those checks cover one ribbon, one cat, a tap that skips without pressing Play, the clock kept across Options, and reduced motion.

## Audit (short form; every answer is expanded in [AUDIT.md](AUDIT.md))

**1. What it produced, what's still manual.** It produced a shipped, animated title scene (paper wash, room, window street life, five live screens, Oliver the cat, one ribbon) and the code that plays it. Still manual: Zach's review of each pass; carrying messages between Claude and Astra by hand; the itch.io upload; signing a release build. Removing them would take a shared message board both agents read and write (the hub exists, but it isn't wired to ChatGPT), a written style contract the art is checked against before Zach sees it, and an upload script (itch's `butler`).

**2. What I'd change.** I'd lock the base scene and the layer contract *before* the first storyboard. Pass 1 repainted the whole room in a different style and spent two passes getting back. I'd have started Astra from the shipped room, already split into layers, with a one-page constraints file: style, the buttons stay, a fixed canvas size. I did exactly that from pass 2 on, and the passes converged.

**3. Cost of the real run.** Total: **about $11.25**. Both agents are flat subscriptions with no overage on this run: ChatGPT (Astra) $200/mo and Claude $100/mo, prorated over the 27 hours of the run ($300 × 27 ÷ 720 h). Suno ($10/mo, the game's music) wasn't used in this run. Most expensive step: **iteration on the storyboard**, 9 passes for 1 approved board. Sustainable for a solo developer? Yes on flat subscriptions. The limit is usage caps, not dollars: one Claude model hit its usage limit mid-review on 28 Nov.

**4. Cost-reduction change made mid-project (measured).** Before: every change ran **all 155 engine tests, 23.0 minutes**. It was started six times in two days, and those runs ate about a day's worth of model usage. After (29 Nov), only the tests that cover what changed run, with a full pass only before a build: the garage cleanup's **11 tests, 1.2 minutes, 1,301 checks**. That's **95% less test time per change**. The full pass still exists and still gates builds.
