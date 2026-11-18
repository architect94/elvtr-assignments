#!/usr/bin/env node
// loop.mjs — Generator → Evaluator → Refiner for Evolution of Gaming story letters. No human step inside the loop.
//
//   node loop.mjs --root C:\eog\a4                         rewrite the opening letters and save receipts
//   node loop.mjs --root C:\eog\a4 --write                 also write the accepted letters into the game's scenes file
//   node loop.mjs --root <dir> --scenes first_contract,first_ledger
//
// The model is reached one of two ways, chosen with --via api|cli (default: cli when no ANTHROPIC_API_KEY is set):
//   api  the Messages API with ANTHROPIC_API_KEY
//   cli  the installed Claude Code command (`claude -p`), signed in with a Claude subscription; no API key, no tools
// Either way the loop itself is the same code and no human reads or edits anything between rounds.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGame, editable, apply, moment } from "./game.mjs";
import { codeScores, evaluatorPrompt, total } from "./evaluate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SCENES = ["founders_notebook", "relay_introduction", "first_contract", "first_ledger", "first_release_letter"];

const parseJSON = (t) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b <= a) throw new Error("no JSON object in reply"); return JSON.parse(t.slice(a, b + 1)); };

export function generatorPrompt(game, original, cast, mom) {
  return [
    "You are the Generator in a content loop for Evolution of Gaming, a Godot studio-management game. The player founds a one-person game studio in a garage on 1 November 1971 and grows it through the real history of the industry, where every real company and product has a fictional stand-in.",
    `Rewrite this in-game letter so it fits the game as it now plays. Keep its purpose and its choices; change only the words.`,
    `SPEAKER: ${cast.display_name}, ${cast.role}. Voice: ${cast.voice}. Introduction line: ${cast.introduction}`,
    `WHERE THE PLAYER IS:\n${mom}`,
    `WHAT EACH CHOICE ACTUALLY DOES (describe nothing more):\n${original.choices.map((c) => `- ${c.id}: writes ${JSON.stringify(c.writes)}; proposal ${JSON.stringify(c.proposal)}`).join("\n")}`,
    `CURRENT LETTER:\n${JSON.stringify(editable(original), null, 1)}`,
    "Headline 8-40 characters. Body 120-360 characters, one to three short paragraphs. Choice labels 4-40 characters, outcomes 20-140. Plain 1970s words. Fictional names only.",
    'Reply with one JSON object only, same shape as CURRENT LETTER: {"headline":"","body":"","choices":[{"id":"","label":"","tradeoff":"","outcome_copy":""}]}',
  ].join("\n\n");
}

// The Refiner sees the same ground truth as the Generator (speaker, moment, wiring) plus the flagged rules in full.
// Without it the first live run (18 Nov) drifted: it guessed at the voice and invented facts the game never recorded.
export function refinerPrompt(current, failing, context = {}) {
  const { rubric, cast, mom, original } = context;
  const rule = (id) => rubric?.rules.find((r) => r.id === id)?.rule || "";
  return [
    "You are the Refiner in a content loop for Evolution of Gaming, a Godot studio-management game set in a one-person garage studio from 1 November 1971. Fix only what the Evaluator flagged. Keep everything that scored well word for word. Invent no event, decision or detail the game has not recorded; use only what is given here.",
    cast ? `SPEAKER: ${cast.display_name}, ${cast.role}. Voice: ${cast.voice}. Introduction line: ${cast.introduction}` : "",
    mom ? `WHERE THE PLAYER IS:\n${mom}` : "",
    original ? `WHAT EACH CHOICE ACTUALLY DOES (describe nothing more):\n${original.choices.map((c) => `- ${c.id}: writes ${JSON.stringify(c.writes)}; proposal ${JSON.stringify(c.proposal)}`).join("\n")}` : "",
    `FLAGGED (rule, score out of 10, what the rule asks, the Evaluator's reason):\n${failing.map((f) => `- ${f.id} ${f.score}/10\n  rule: ${rule(f.id)}\n  reason: ${f.reason}`).join("\n")}`,
    `CURRENT LETTER:\n${JSON.stringify(current, null, 1)}`,
    "Headline 8-40 characters. Body 120-360 characters, one to three short paragraphs. Choice labels 4-40 characters, outcomes 20-140. Plain 1970s words. Fictional names only.",
    'Reply with one JSON object only, same shape: {"headline":"","body":"","choices":[{"id":"","label":"","tradeoff":"","outcome_copy":""}]}',
  ].filter(Boolean).join("\n\n");
}

export async function evaluate(game, rubric, original, candidate, cast, mom, model) {
  const scores = codeScores(game, original, candidate);
  const reply = parseJSON(await model(evaluatorPrompt(game, rubric, original, candidate, cast, mom), "evaluator"));
  for (const r of rubric.rules.filter((x) => x.kind === "model")) {
    const s = reply[r.id] || {};
    scores[r.id] = { score: Math.max(0, Math.min(10, Math.round(Number(s.score)))) || 0, reason: String(s.reason || "The Evaluator gave no reason; scored 0.") };
  }
  return { scores, total: total(rubric, scores) };
}

export async function runScene(game, rubric, sceneId, model, log = () => {}) {
  const original = game.scenes.scenes.find((s) => s.id === sceneId);
  if (!original) throw new Error(`no scene ${sceneId}`);
  const cast = game.scenes.cast.find((c) => c.id === original.speaker_id);
  const mom = moment(game, original);
  const rounds = [];
  const before = await evaluate(game, rubric, original, original, cast, mom, model);
  log(`  ${sceneId}: current text scores ${before.total}`);
  // A letter that already fits is kept word for word: the loop enforces the rules, it does not rewrite for its own sake.
  const beforeFailing = rubric.rules.filter((r) => before.scores[r.id].score < rubric.fix_below).map((r) => r.id);
  if (before.total >= rubric.threshold && beforeFailing.length === 0) {
    log(`  ${sceneId}: already fits; kept as it is`);
    return { scene: sceneId, accepted: true, kept: true, before: before.total, final: before.total, rounds: [{ round: 0, role: "current", letter: editable(original), scores: before.scores, total: before.total, fixing: [] }], result: original };
  }
  let edit = parseJSON(await model(generatorPrompt(game, original, cast, mom), "generator"));
  for (let round = 1; round <= rubric.max_rounds; round++) {
    const candidate = apply(original, edit);
    const ev = await evaluate(game, rubric, original, candidate, cast, mom, model);
    const failing = rubric.rules.map((r) => ({ id: r.id, ...ev.scores[r.id] })).filter((f) => f.score < rubric.fix_below);
    rounds.push({ round, role: round === 1 ? "generator" : "refiner", letter: editable(candidate), scores: ev.scores, total: ev.total, fixing: failing.map((f) => f.id) });
    log(`  ${sceneId}: round ${round} scores ${ev.total}${failing.length ? ` (fixing ${failing.map((f) => `${f.id} ${f.score}`).join(", ")})` : ""}`);
    if (ev.total >= rubric.threshold && failing.length === 0) return { scene: sceneId, accepted: true, before: before.total, final: ev.total, rounds, result: candidate };
    if (round === rubric.max_rounds) break;
    edit = parseJSON(await model(refinerPrompt(editable(candidate), failing, { rubric, cast, mom, original }), "refiner"));
  }
  const best = rounds.reduce((a, b) => (b.total > a.total ? b : a));
  return { scene: sceneId, accepted: false, before: before.total, final: best.total, rounds, result: apply(original, best.letter) };
}

export function anthropicModel({ model = process.env.EOG_AGENT_MODEL || "claude-sonnet-5-5" } = {}) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set in this shell");
  const usage = { input: 0, output: 0, calls: 0 };
  const call = async (prompt) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: 2000, messages: [{ role: "user", content: prompt }] }) });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    usage.input += body.usage.input_tokens; usage.output += body.usage.output_tokens; usage.calls++;
    return body.content.map((c) => c.text || "").join("");
  };
  call.usage = usage; call.model = model;
  return call;
}

/// The same call shape through Claude Code's print mode: one fresh, tool-less, single-turn process per call,
/// the prompt on stdin, the reply read from the JSON envelope. Uses the laptop's Claude sign-in, not an API key.
export function cliModel({ model = process.env.EOG_AGENT_MODEL || "claude-sonnet-5-5", command = process.env.EOG_CLAUDE_CLI || "claude" } = {}) {
  const usage = { input: 0, output: 0, calls: 0 };
  const call = async (prompt) => {
    const args = ["-p", "--output-format", "json", "--model", model, "--max-turns", "1", "--tools", ""];
    const run = spawnSync(command, args, { input: prompt, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, shell: process.platform === "win32", timeout: 10 * 60 * 1000 });
    if (run.error) throw new Error(`could not start ${command}: ${run.error.message}`);
    if (run.status !== 0) throw new Error(`${command} exited ${run.status}: ${(run.stderr || run.stdout || "").slice(0, 300)}`);
    const body = JSON.parse(run.stdout);
    if (body.is_error) throw new Error(`${command}: ${String(body.result).slice(0, 300)}`);
    const u = body.usage || {};
    usage.input += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0); usage.output += u.output_tokens || 0; usage.calls++;
    return String(body.result || "");
  };
  call.usage = usage; call.model = `${model} via claude cli`;
  return call;
}

export function chooseModel(via) {
  if (via === "api") return anthropicModel();
  if (via === "cli") return cliModel();
  return process.env.ANTHROPIC_API_KEY ? anthropicModel() : cliModel();
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
  const root = resolve(arg("--root", process.env.EOG_ROOT || "."));
  const rubric = JSON.parse(readFileSync(join(HERE, "rubric.json"), "utf8"));
  const game = loadGame(root);
  const ids = arg("--scenes", DEFAULT_SCENES.join(",")).split(",");
  const model = chooseModel(arg("--via", process.env.EOG_AGENT_VIA));
  const run = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const outDir = resolve(HERE, "..", "evidence", run);
  mkdirSync(outDir, { recursive: true });
  console.log(`Evolution of Gaming story letters · ${game.openingDate} opening · model ${model.model} · threshold ${rubric.threshold}`);
  const results = [];
  for (const id of ids) { const r = await runScene(game, rubric, id, model, console.log); results.push(r); writeFileSync(join(outDir, `${id}.json`), JSON.stringify(r, null, 2) + "\n"); }
  const summary = { run, root, model: model.model, rubric_threshold: rubric.threshold, sources: game.sources, usage: model.usage, scenes: results.map((r) => ({ scene: r.scene, accepted: r.accepted, before: r.before, final: r.final, rounds: r.rounds.length })) };
  writeFileSync(join(outDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  console.log(`\n${results.filter((r) => r.accepted).length}/${results.length} accepted · ${model.usage.calls} calls · ${model.usage.input} in / ${model.usage.output} out tokens · receipts in ${outDir}`);
  if (process.argv.includes("--write")) {
    const file = join(root, "source/data/story_studio_scenes.json");
    const data = JSON.parse(readFileSync(file, "utf8"));
    for (const r of results.filter((x) => x.accepted)) data.scenes[data.scenes.findIndex((s) => s.id === r.scene)] = r.result;
    writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
    console.log(`Wrote ${results.filter((r) => r.accepted).length} accepted letter(s) into ${file}`);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
