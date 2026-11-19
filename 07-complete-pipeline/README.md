# Evolution of Gaming — Complete AI Dev Pipeline (ELVTR Assignment #7)

**Status: in progress. Due 29 November 2026, 11:59 PM ET.** This README follows the assignment template; sections marked *(pending)* are filled from the recorded run, not from memory.

## Play it (gate criterion)

**Playable link:** *(pending — the web build is being cut down from 387 MB to ~138 MB on the game's `task/web-build-size` branch so it loads inside the two-minute gate; it will be hosted on itch.io.)*

How to play in under two minutes: open the link, wait for the title screen, press **New studio**, name your studio, and take the first paid job from the garage card. No install, no account.

**Student:** Zach Sutterfield · **Capstone game:** Evolution of Gaming · **Engine:** Godot 4.5.2 (web export; Android debug APK also built)

**Game concept:** a studio-management game that opens on 1 November 1971, before the first commercial video game, in a garage borrowed from your uncle Steve. You take paid work, buy your first platform when one exists, make games, hire, move, and grow through the real history of the industry, with every real company and product as a fictional stand-in and your own studio written into the news.

## Pipeline source code and engine integration

**Pipeline repository:** `architect94/elvtr-assignments` (this repo) — the pipeline is the audio pipeline: *(pending: folder name)*. The game repository is `architect94/evolution-of-gaming`.

**Pipeline run video:** *(pending — screen recording of the next real run: the licensed music/sound library matched against the game's music and sound slots, with Suno/synthesized fallbacks for anything the library lacks.)*

**Automated flow:** the pipeline writes finished OGG files and a manifest (`source/assets/audio/music/music_manifest.json`) into the game checkout; the game's music player reads the manifest at start (roles → files, loop offsets applied in code), so a new or replaced track plays in the engine with no .import edit, scene change or code change. Sound effects follow the same pattern *(pending: SFX manifest)*.

## Pipeline audit and cost analysis

*(The template header says ">20 PAGE"; the rubric says a ~1-page README audit. Asking Avery on 23 Nov which applies; this README is written to the rubric's length and can be expanded.)*

### 1. Pipeline production and functionality
- **What did the pipeline produce?** *(pending: the list of tracks and sounds present in the playable build, with their source — library, Suno, or synthesized — and the manifest entries that prove it.)*
- **What manual steps remain?** *(pending: known today — Zach's listen-and-pick on candidate reels; the Settings slider default; editor re-import on first open.)*
- **What would it take to eliminate them?** *(pending)*

### 2. Architectural reflection
- **Decision to change:** *(pending — candidate: Suno tracks were generated and looped first, then a licensed human-made library was bought; the library should have been the first pass and the generator the fallback.)*
- **Specific alternative:** *(pending)*

### 3. Cost analysis (from the actual run)
- **Total actual run cost:** $*(pending)* — measured from the recorded run's receipts (model tokens, Suno credits, library licence amortisation).
- **Most expensive pipeline step:** *(pending)*
- **Solo/small-team sustainability:** *(pending)*

### 4. Mid-project cost-reduction change
- **Strategy/prompting — before:** *(pending)* | **after:** *(pending)*
- **Token/API cost — before:** *(pending)* | **after:** *(pending)*

## Questions for Avery (23 Nov)
1. The template says ">20 PAGE" for the audit; the rubric calls for a roughly one-page README audit. Are both required?
2. Does a direct Godot desktop download count for the two-minute playable-link requirement, or must it be a browser build?

## Evidence
`evidence/` *(pending — one folder per recorded run: receipts with token counts and costs, the video link, the manifest diff, and the in-game capture of the files playing.)*
