// npm test — proves the loop on the real game data with a scripted model: no key, no Godot.
// The scripted Generator makes four planted mistakes; the Evaluator must score (not pass/fail) and explain them,
// and the Refiner must fix them with no human step, while the game's wiring stays byte-identical.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { loadGame, editable } from "../game.mjs";
import { codeScores, total } from "../evaluate.mjs";
import { runScene } from "../loop.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.env.EOG_ROOT || process.argv[2] || join(HERE, "fixture"));
const game = loadGame(root);
const rubric = JSON.parse(readFileSync(join(HERE, "..", "rubric.json"), "utf8"));
const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  → " + JSON.stringify(got).slice(0, 400)}`); };

const original = game.scenes.scenes.find((s) => s.id === "first_contract");
const base = editable(original);
// Planted mistakes: a real name (Pong), a name before it exists (Rally Table, 1972-11-29), a modern word (online), a wrong uncle.
const bad = { ...base, headline: "A paid job from Lantern", body: "Your uncle Rafael says you've been busy. A venue down the road wants its Pong cabinet's controls looked at, the way Rally Table does it, and the details are online. It pays, and it won't take long." };
const fixed = { ...base, headline: "A paid job from Lantern", body: "Steve tells me you've been keeping busy. One of our venues needs a cabinet's controls looked at before the weekend crowd.\n\nIt pays, and it's close to the work you've been doing. Want the details?" };

let refinerSaw = null;
const scripted = async (prompt, role) => {
  if (role === "generator") return JSON.stringify(bad);
  if (role === "refiner") { refinerSaw = prompt; return JSON.stringify(fixed); }
  // evaluator: the model-scored rules; scores are graded, never pass/fail
  const clean = prompt.includes("keeping busy");
  return JSON.stringify(Object.fromEntries(rubric.rules.filter((r) => r.kind === "model").map((r) => [r.id, clean ? { score: 9, reason: "Plain, specific and in Mara's voice." } : { score: 6, reason: "Reads like a notice, not Mara asking a practical question." }])));
};

const sc = codeScores(game, original, { ...original, ...bad });
check("Evaluator scores each rule 0-10 with a reason (not pass/fail)", Object.values(sc).every((s) => Number.isInteger(s.score) && s.score >= 0 && s.score <= 10 && s.reason.length > 10), sc);
check("Real name is caught from the game's own timeline ids", sc.stand_in_names.score < 10 && /Pong/.test(sc.stand_in_names.reason), sc.stand_in_names);
check("A stand-in named before its timeline date is caught", sc.chronology.score < 10 && /Rally Table \(first appears 1972-11-29\)/.test(sc.chronology.reason), sc.chronology);
check("Modern words are caught", sc.period_words.score < 10 && /online/.test(sc.period_words.reason), sc.period_words);
check("The uncle's old name is caught", sc.facts.score < 10 && /Rafael/.test(sc.facts.reason), sc.facts);
check("Scores are graded: one real name costs less than two", (() => { const two = codeScores(game, original, { ...original, ...bad, body: bad.body + " Atari too." }); return two.stand_in_names.score < sc.stand_in_names.score; })());

const wired = codeScores(game, original, { ...original, ...bad, trigger: { ...original.trigger, not_before: "1971-11-01" } });
check("Changing the game's wiring (trigger date) is caught", wired.structure_locked.score < 10 && /trigger/.test(wired.structure_locked.reason), wired.structure_locked);

const run = await runScene(game, rubric, "first_contract", scripted);
check("Loop: round 1 scores below threshold, so it refines without a human", run.rounds[0].total < rubric.threshold && run.rounds.length === 2, run.rounds.map((r) => r.total));
// Every rule scored under the rubric's fix_below (7 since Zach's call of 17 Nov) reaches the Refiner with its reason;
// a rule at or above it (the planted "online" scores 7, a small quibble) is kept, not rewritten.
const flagged = Object.entries(run.rounds[0].scores).filter(([, v]) => v.score < rubric.fix_below).map(([k]) => k);
check("Loop: the Refiner is told exactly which rules failed and why", flagged.length >= 3 && ["stand_in_names", "chronology", "facts"].every((id) => flagged.includes(id)) && flagged.every((id) => refinerSaw.includes(id)) && refinerSaw.includes("Rally Table"), { flagged, saw: refinerSaw?.slice(0, 200) });
check("Loop: the refined letter is accepted above threshold", run.accepted && run.final >= rubric.threshold, { final: run.final });
check("Loop: the game's wiring is byte-identical in the accepted letter", ["id", "speaker_id", "trigger", "delivery", "seen_key", "content_status"].every((k) => JSON.stringify(run.result[k]) === JSON.stringify(original[k])) && run.result.choices.every((c, i) => JSON.stringify(c.writes) === JSON.stringify(original.choices[i].writes) && JSON.stringify(c.proposal) === JSON.stringify(original.choices[i].proposal)));
check("Loop: every round's scores and reasons are kept as the receipt", run.rounds.every((r) => Object.keys(r.scores).length === rubric.rules.length && Object.values(r.scores).every((s) => s.reason)));
check("Total is a weighted score out of 100", total(rubric, run.rounds[1].scores) === run.final && run.final <= 100);

console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed (game data: ${root})`);
process.exit(results.every(Boolean) ? 0 : 1);
