// evaluate.mjs — the Evaluator. Every rule returns a score 0-10 and a reason; nothing is pass/fail.
// Code rules are scored against the game's own data; model rules are scored by the model with the cast and moment in hand.
import { editable } from "./game.mjs";

const LOCKED = ["id", "kind", "speaker_id", "trigger", "delivery", "priority", "seen_key", "content_status"];
const PERIOD_WORDS = ["online", "internet", "e-mail", "email", "app", "apps", "website", "download", "upload", "smartphone", "laptop", "texting", "streaming", "pixel art", "indie", "gamer", "startup", "dlc", "content creator"];
const FACTS = [
  { wrong: /\buncle (?!Steve\b)[A-Z][a-z]+/g, say: "the uncle is Steve" },
  { wrong: /\bRafael\b/g, say: "Rafael was renamed Steve (decision 2026-11-12)" },
];
const text = (s) => [s.headline, s.body, ...s.choices.flatMap((c) => [c.label, c.tradeoff, c.outcome_copy])].join("\n");
const clamp = (n) => Math.max(0, Math.min(10, n));

export function codeScores(game, original, candidate) {
  const out = {};
  // structure_locked: each changed wiring field costs 4 points.
  const changed = [];
  for (const k of LOCKED) if (JSON.stringify(original[k]) !== JSON.stringify(candidate[k])) changed.push(k);
  if (original.choices.length !== candidate.choices.length) changed.push("number of choices");
  original.choices.forEach((c, i) => { const d = candidate.choices[i] || {}; for (const k of ["id", "writes", "proposal", "safe_default"]) if (JSON.stringify(c[k]) !== JSON.stringify(d[k])) changed.push(`choices[${i}].${k}`); });
  out.structure_locked = { score: clamp(10 - 4 * changed.length), reason: changed.length ? `Changed game wiring: ${changed.join(", ")}.` : "Only the writable text changed; ids, trigger, writes and proposals are identical." };

  // lengths: each out-of-range field costs 2 points.
  const bad = [];
  const range = (name, s, lo, hi) => { if (s.length < lo || s.length > hi) bad.push(`${name} is ${s.length} characters (wants ${lo}-${hi})`); };
  range("headline", candidate.headline, 8, 40); range("body", candidate.body, 120, 360);
  if (candidate.body.split(/\n\n+/).length > 3) bad.push("body has more than three paragraphs");
  candidate.choices.forEach((c) => { range(`choice '${c.id}' label`, c.label, 4, 40); range(`choice '${c.id}' outcome`, c.outcome_copy || "", 20, 140); });
  out.lengths = { score: clamp(10 - 2 * bad.length), reason: bad.length ? bad.join("; ") + "." : "Headline, body, labels and outcomes all fit the letter card." };

  const all = text(candidate);
  // stand_in_names: each real name costs 5 points.
  const real = game.realNames.filter((n) => new RegExp(`\\b${n.replace(/ /g, "\\s+")}\\b`).test(all)); // case-sensitive: proper nouns, so "elite" or "spectrum" are not flagged
  out.stand_in_names = { score: clamp(10 - 5 * real.length), reason: real.length ? `Real names the game never prints: ${real.join(", ")}. Use the game's stand-ins.` : "No real company or product names; only the game's fictional stand-ins." };

  // chronology: each name used before its first timeline date costs 5 points.
  const date = candidate.trigger.not_before;
  const early = [...game.firstSeen].filter(([name, first]) => first > date && new RegExp(`\\b${name}\\b`).test(all)).map(([n, f]) => `${n} (first appears ${f})`);
  out.chronology = { score: clamp(10 - 5 * early.length), reason: early.length ? `Named before it exists on ${date}: ${early.join(", ")}.` : `Nothing is named before it exists on ${date}.` };

  // period_words: each costs 3 points.
  const words = PERIOD_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(all));
  out.period_words = { score: clamp(10 - 3 * words.length), reason: words.length ? `Words the period did not have: ${words.join(", ")}.` : "No words out of the 1971-72 period." };

  // facts: each wrong fact costs 4 points.
  const wrong = FACTS.flatMap((f) => [...all.matchAll(f.wrong)].map((m) => `'${m[0]}' (${f.say})`));
  out.facts = { score: clamp(10 - 4 * wrong.length), reason: wrong.length ? `Contradicts the game: ${wrong.join(", ")}.` : "Names and places match the game's data." };
  return out;
}

export function evaluatorPrompt(game, rubric, original, candidate, cast, moment) {
  const modelRules = rubric.rules.filter((r) => r.kind === "model");
  return [
    "You are the Evaluator in a content loop for Evolution of Gaming, a Godot studio-management game that opens on 1 November 1971.",
    `Score this story letter on each rule from 0 to 10 and give a one or two sentence reason. Score against the scale and each rule's anchors, not against a perfect letter you imagine: ${Object.entries(rubric.scale || {}).map(([k, v]) => `${k} = ${v}`).join(" ")} When you score under 8, quote the words at fault. Never answer pass/fail. Judge each rule on its own.`,
    `SPEAKER (from the game's cast list): ${cast.display_name}, ${cast.role}. Voice: ${cast.voice}`,
    `WHERE THE PLAYER IS:\n${moment}`,
    `WHAT EACH CHOICE ACTUALLY DOES IN THE GAME:\n${original.choices.map((c) => `- ${c.id}: writes ${JSON.stringify(c.writes)}; proposal ${JSON.stringify(c.proposal)}`).join("\n")}`,
    `RULES:\n${modelRules.map((r) => `- ${r.id}: ${r.rule}${r.anchors ? `\n    10: ${r.anchors["10"]}\n    8: ${r.anchors["8"]}\n    5: ${r.anchors["5"]}` : ""}`).join("\n")}`,
    `LETTER:\n${JSON.stringify(editable(candidate), null, 1)}`,
    `Reply with one JSON object only: {${modelRules.map((r) => `"${r.id}":{"score":0,"reason":"..."}`).join(",")}}`,
  ].join("\n\n");
}

export function total(rubric, scores) {
  let sum = 0, weight = 0;
  for (const r of rubric.rules) { if (!scores[r.id]) continue; sum += scores[r.id].score * r.weight; weight += r.weight; }
  return weight ? Math.round((sum / weight) * 10) : 0;
}
