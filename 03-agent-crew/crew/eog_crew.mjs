#!/usr/bin/env node
// Evolution of Gaming (EOG) — "Opening-era Work Crew"
// Raw orchestration code for ELVTR Assignment #3.
//
// Three agents coordinate through the local Paperclip server to produce an EOG-format
// content candidate for Evolution of Gaming: new freelance contract briefs that open in
// November–December 1971, shaped like source/data/freelance_briefs_v1.json.
//
//   1. Historical Researcher        -> sourced list of paid tech work available from Nov 1971
//   2. Economy & Balance Analyst    -> turns that research into contract briefs on EOG's scale
//   3. Editor (Content & UI)        -> reviews both, returns verdict + final briefs
//
// This script is the orchestrator: it creates one Paperclip issue per stage, assigns it to
// the agent, injects the previous stage's output into the next stage's brief, polls until
// the agent posts its JSON document, validates every stage, applies the reviewer's verdict as a gate,
// and checks the final fields/shapes and an illustrative economy scenario before writing ./output.
//
// Exit codes: 0 candidate written (ACCEPT / ACCEPT_WITH_CHANGES), 3 reviewer said REVISE (draft kept, not approved),
//             2 a stage timed out, 1 any other stop (e.g. Paperclip unreachable). Finished stages are kept for --resume.
// Usage:   node eog_crew.mjs                 (live run against http://127.0.0.1:3100)
//          node eog_crew.mjs --resume        (continue an interrupted run from output/run_state.json)
//          PAPERCLIP_URL=http://127.0.0.1:4100 node eog_crew.mjs   (e.g. the mock server)
// Needs:   Node 18+ (built-in fetch). No npm packages and no keys embedded here. A live run needs my
//          configured local Paperclip server (local-trust board API) with these agents and their AI
//          accounts connected inside Paperclip.

import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "output");
const BASE = (process.env.PAPERCLIP_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const COMPANY = process.env.PAPERCLIP_COMPANY || "eebc9bf8-78c6-4fcf-bf10-1ba0b3e38923";
const STAGE_TIMEOUT_MIN = Number(process.env.STAGE_TIMEOUT_MIN || 30);
const POLL_SEC = Number(process.env.POLL_SEC || 20);
const REWAKE_MIN = Number(process.env.REWAKE_MIN || 4);
const DOC_KEY = "crew-output";
const RESUME = process.argv.includes("--resume");

// ---- Game facts the crew must respect (from source/data/economy_balance.json and freelance_briefs_v1.json)
const GAME = {
  opening: "1971-11-01",
  firstExistingContract: "1972-01-01",
  founderWorkPerWeek: 14,
  garageRentPerWeekCents: 33000,
  existingBriefs: [
    { id: "contract.intro_controls_v1", work: 6, cash_cents: 30000, data: 6 },
    { id: "contract.maintenance_v1", work: 14, cash_cents: 65000, data: 4 },
  ],
  arts: ["work", "platforms", "letters"],
};

// ---------------------------------------------------------------- logging
mkdirSync(OUT, { recursive: true });
const log = [];
function say(msg, extra) {
  const line = { at: new Date().toISOString(), msg, ...(extra ? { extra } : {}) };
  log.push(line);
  console.log(`[${line.at.slice(11, 19)}] ${msg}`);
  writeFileSync(join(OUT, "run_log.json"), JSON.stringify(log, null, 2));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- Paperclip API
async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const agentsByName = async () =>
  Object.fromEntries((await api("GET", `/api/companies/${COMPANY}/agents`)).map((a) => [a.name, a]));
const listRuns = async () => {
  const r = await api("GET", `/api/companies/${COMPANY}/heartbeat-runs`);
  return Array.isArray(r) ? r : r.runs || [];
};

// Pull the first JSON object out of a document or comment body (raw or ```json fenced).
function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced && fenced[1], text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf("{"), end = c.lastIndexOf("}");
    if (start < 0 || end <= start) continue;
    try { return JSON.parse(c.slice(start, end + 1)); } catch { /* try next */ }
  }
  return null;
}

async function readStageOutput(issueId) {
  // Preferred channel: the issue document the brief asks for.
  try {
    const doc = await api("GET", `/api/issues/${issueId}/documents/${DOC_KEY}`);
    const parsed = extractJson(doc && (doc.body ?? doc.content ?? doc.latestRevision?.body));
    if (parsed) return { parsed, via: "document" };
  } catch { /* not written yet */ }
  // Fallback: a ```json block in the agent's latest comment.
  const cs = await api("GET", `/api/issues/${issueId}/comments`);
  const arr = (Array.isArray(cs) ? cs : cs.comments || []).filter((c) => c.authorAgentId);
  for (const c of arr.reverse()) {
    const parsed = extractJson(c.body);
    if (parsed) return { parsed, via: "comment" };
  }
  return null;
}

// ---------------------------------------------------------------- stage runner
async function runStage(stage, agent, input, state) {
  const saved = state.stages[stage.key];
  if (saved?.output) { say(`${stage.label}: reusing finished output from issue ${saved.identifier}`); return saved.output; }

  // A saved, unfinished stage is reused only if the same agent still owns it; a reviewer swap starts a fresh issue.
  if (saved?.issueId && saved.agent !== agent.name) say(`${stage.label}: agent changed from ${saved.agent} to ${agent.name}; opening a fresh issue (previous: ${saved.identifier})`);
  let issue = saved?.issueId && saved.agent === agent.name ? await api("GET", `/api/issues/${saved.issueId}`) : null;
  if (!issue) {
    issue = await api("POST", `/api/companies/${COMPANY}/issues`, {
      title: `CREW ${state.runId} · ${stage.title}`,
      status: "todo",
      priority: "high",
      assigneeAgentId: agent.id,
      description: stage.brief(input),
    });
    state.stages[stage.key] = { issueId: issue.id, identifier: issue.identifier, agent: agent.name, startedAt: new Date().toISOString() };
    saveState(state);
  }
  say(`${stage.label}: ${issue.identifier} assigned to ${agent.name}`);

  const t0 = Date.now(); let lastWake = Date.now(); let sawRun = false;
  while (Date.now() - t0 < STAGE_TIMEOUT_MIN * 60000) {
    await sleep(POLL_SEC * 1000);
    const out = await readStageOutput(issue.id);
    if (out) {
      const problems = stage.validate(out.parsed);
      if (problems.length === 0) {
        state.stages[stage.key].output = out.parsed;
        state.stages[stage.key].finishedAt = new Date().toISOString();
        state.stages[stage.key].via = out.via;
        saveState(state);
        say(`${stage.label}: valid output received (${out.via}), ${stage.summary(out.parsed)}`);
        return out.parsed;
      }
      say(`${stage.label}: output present but invalid; waiting for a corrected version`, problems);
    }
    const runs = (await listRuns()).filter((r) => r.agentId === agent.id && r.createdAt >= state.stages[stage.key].startedAt);
    const live = runs.find((r) => ["running", "queued"].includes(r.status));
    if (live) { sawRun = true; lastWake = Date.now(); continue; }
    const failed = runs.find((r) => r.status === "failed");
    if (failed) say(`${stage.label}: agent run failed (${(failed.error || "").slice(0, 120)})`);
    // Paperclip occasionally drops a wake. Re-arm the assignment (a task-bound wake) rather
    // than calling a manual wakeup, whose runs cannot write to the issue.
    if (Date.now() - lastWake > REWAKE_MIN * 60000) {
      say(`${stage.label}: no live run${sawRun ? " after the last one ended" : ""}; re-arming the assignment`);
      await api("PATCH", `/api/issues/${issue.id}`, { status: "backlog" });
      await api("PATCH", `/api/issues/${issue.id}`, { status: "todo" });
      lastWake = Date.now();
    }
  }
  throw new StageTimeout(`${stage.label} produced no valid output within ${STAGE_TIMEOUT_MIN} min (issue ${issue.identifier})`);
}
class StageTimeout extends Error {}

function saveState(s) { writeFileSync(join(OUT, "run_state.json"), JSON.stringify(s, null, 2)); }

// ---------------------------------------------------------------- the three stages
const COMMON_RULES = `
RULES FOR THIS TASK (orchestrated crew run, not a pipeline handoff):
- Content only. Do not open a checkout, edit game files, run Godot or tests, or use git.
- Write your result as ONE JSON object in this issue's document with key "${DOC_KEY}"
  (PUT /api/issues/{this issue id}/documents/${DOC_KEY} with {"title":"Crew output","format":"markdown","body":"<the JSON>"}).
  If the document call fails, post the JSON in a \`\`\`json fenced block as a comment instead.
- Do not reassign this issue or create follow-up issues; the crew script routes the output.
- When the JSON is saved, set this issue's status to "done".
Game: Evolution of Gaming (EOG), a Godot studio-management game. The campaign opens 1971-11-01 in a garage.
Problem from Zach's first playtest: every paid contract opens 1972-01-01, so a new founder has no way to earn
between the November opening and January while paying $330/week garage rent.`;

const STAGES = [
  {
    key: "research", label: "Stage 1 · Research", title: "Opening-era paid work: sourced plausibility list",
    agentName: "Historical Researcher",
    brief: () => `${COMMON_RULES}

YOUR ROLE: Historical Researcher.
Produce 5–7 kinds of paid work a technology-minded founder in the US could plausibly get between
1971-11-01 and 1971-12-31 (repair, assembly, contract programming, technical writing, venue/coin-op service, etc.).
You may reuse your accepted XAL-209 plausibility matrix. No invented history; mark confidence honestly.

OUTPUT JSON SHAPE:
{"items":[{"kind":"short name","earliest_date":"YYYY-MM-DD","prerequisites":"tools/clients needed",
"rationale":"why it existed then","source":"citation or 'XAL-209 row N'","confidence":"high|medium|low"}]}`,
    validate: (o) => {
      const p = [];
      if (!Array.isArray(o.items) || o.items.length < 3) p.push("items must be an array of at least 3");
      for (const [i, it] of (o.items || []).entries()) {
        if (!it.kind) p.push(`items[${i}].kind missing`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(it.earliest_date || "")) p.push(`items[${i}].earliest_date not YYYY-MM-DD`);
        if (!it.source) p.push(`items[${i}].source missing`);
      }
      return p;
    },
    summary: (o) => `${o.items.length} sourced work types`,
  },
  {
    key: "design", label: "Stage 2 · Economy design", title: "Opening-era contract briefs (game-ready)",
    agentName: "Economy & Balance Analyst",
    brief: (input) => `${COMMON_RULES}

YOUR ROLE: Economy & Balance Analyst.
Turn the Historical Researcher's list (below) into 4–6 NEW freelance contract briefs that open in Nov–Dec 1971,
in the exact schema of source/data/freelance_briefs_v1.json. Keep the existing two briefs' scale:
contract.intro_controls_v1 = 6 work / $300 / 6 Data; contract.maintenance_v1 = 14 work / $650 / 4 Data.
The founder does 14 work per week. Garage rent is $330/week. Aim for: a founder who works most weeks can cover
rent and save part of a first game, but paid work still competes with building games (a real time-vs-money choice).
Titles and descriptions: short, concrete, a little humorous (founder just moved into a garage, tinkering with tech,
convinced video games will be big). Only use work types the research supports.

RESEARCH INPUT (stage 1 output):
${JSON.stringify(input.research, null, 2)}

OUTPUT JSON SHAPE:
{"briefs":[{"id":"contract.<snake_case>_v1","title":"...","description":"...","introduced_on":"1971-MM-DD",
"repeatable":true,"art":"work|platforms|letters","work":<int 1-28>,"cash_cents":<int>,"data":<int 0-10>,
"research_basis":"which research kind supports it"}],
"affordability_note":"one paragraph: weekly income vs $330 rent, and what a founder saves by 1972-01-01"}`,
    validate: (o) => briefProblems(o.briefs, 3),
    summary: (o) => `${o.briefs.length} contract briefs`,
  },
  {
    key: "review", label: "Stage 3 · Editorial review", title: "Review opening-era contract briefs",
    // Independent reviewer. Override with REVIEWER_AGENT (e.g. a Codex-backed agent if the Claude account is down).
    agentName: process.env.REVIEWER_AGENT || "Editor (Content & UI)",
    brief: (input) => `${COMMON_RULES}

YOUR ROLE: independent reviewer (editorial and content review for this crew).
Check the Analyst's briefs (below) against the research (below) and the game's rules:
schema matches freelance_briefs_v1.json; every brief is supported by a research row with an earliest_date on or before its
introduced_on; pay/work scale is consistent with the existing intro (6 work/$300) and maintenance (14 work/$650) briefs;
tone fits the garage-founder opening; no invented history. Fix small problems yourself in the final list.

RESEARCH (stage 1): ${JSON.stringify(input.research)}
DESIGN (stage 2): ${JSON.stringify(input.design)}

OUTPUT JSON SHAPE:
{"verdict":"ACCEPT|ACCEPT_WITH_CHANGES|REVISE","findings":[{"severity":"LOW|MEDIUM|HIGH","text":"..."}],
"briefs":[ final list in the same schema as stage 2, minus research_basis ]}`,
    validate: (o) => {
      const p = [];
      if (!["ACCEPT", "ACCEPT_WITH_CHANGES", "REVISE"].includes(o.verdict)) p.push("verdict must be ACCEPT, ACCEPT_WITH_CHANGES or REVISE");
      if (!Array.isArray(o.findings)) p.push("findings must be an array");
      return p.concat(briefProblems(o.briefs, 1));
    },
    summary: (o) => `verdict ${o.verdict}, ${o.findings.length} findings, ${o.briefs.length} final briefs`,
  },
];

function briefProblems(briefs, min) {
  const p = [];
  if (!Array.isArray(briefs) || briefs.length < min) return [`briefs must be an array of at least ${min}`];
  const seen = new Set();
  for (const [i, b] of briefs.entries()) {
    const at = `briefs[${i}]`;
    if (!/^contract\.[a-z0-9_]+_v\d+$/.test(b.id || "")) p.push(`${at}.id must look like contract.name_v1`);
    if (seen.has(b.id)) p.push(`${at}.id duplicated`); seen.add(b.id);
    if (GAME.existingBriefs.some((e) => e.id === b.id)) p.push(`${at}.id collides with an existing brief`);
    for (const k of ["title", "description"]) if (!b[k] || typeof b[k] !== "string") p.push(`${at}.${k} missing`);
    if (!/^19(71|72)-\d{2}-\d{2}$/.test(b.introduced_on || "")) p.push(`${at}.introduced_on must be a 1971/1972 date`);
    if (typeof b.repeatable !== "boolean") p.push(`${at}.repeatable must be true/false`);
    if (!GAME.arts.includes(b.art)) p.push(`${at}.art must be one of ${GAME.arts.join(", ")}`);
    if (!Number.isInteger(b.work) || b.work < 1 || b.work > 28) p.push(`${at}.work must be an integer 1-28`);
    if (!Number.isInteger(b.cash_cents) || b.cash_cents < 5000 || b.cash_cents > 200000) p.push(`${at}.cash_cents must be an integer 5000-200000`);
    if (!Number.isInteger(b.data) || b.data < 0 || b.data > 10) p.push(`${at}.data must be an integer 0-10`);
  }
  return p;
}

// ---------------------------------------------------------------- orchestrator's own checks
function economyCheck(briefs) {
  // ILLUSTRATIVE SCENARIO, not a maximum and not a payout-timing proof.
  // Each 7-day week from the opening to the first existing contract, the founder repeats the single repeatable
  // brief with the highest pay per work, as many WHOLE times as fit in 14 work. Other mixes of jobs can earn more
  // in the same work budget, and the engine's real payout and rent timing is not modelled here.
  const start = new Date(GAME.opening + "T00:00:00Z"), end = new Date(GAME.firstExistingContract + "T00:00:00Z");
  let week = 0, earned = 0, rent = 0; const plan = [];
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 7), week++) {
    const iso = d.toISOString().slice(0, 10);
    const open = briefs.filter((b) => b.introduced_on <= iso);
    const best = open.filter((b) => b.repeatable).sort((a, b) => b.cash_cents / b.work - a.cash_cents / a.work)[0];
    let cash = 0;
    if (best) { const reps = Math.floor(GAME.founderWorkPerWeek / best.work); cash = reps * best.cash_cents; plan.push({ week_of: iso, brief: best.id, times: reps, cash_cents: cash }); }
    else plan.push({ week_of: iso, brief: null, times: 0, cash_cents: 0 });
    earned += cash; rent += GAME.garageRentPerWeekCents;
  }
  const centsPerWork = briefs.map((b) => b.cash_cents / b.work);
  const scaleRef = 65000 / 14;
  return {
    scenario: "illustrative: highest pay-per-work repeatable brief, whole repetitions within 14 work per week; not a maximum; payout timing not modelled",
    weeks_simulated: week, weeks_with_paid_work: plan.filter((p) => p.brief).length,
    scenario_paid_work_cents: earned, garage_rent_cents: rent,
    scenario_rent_covered_pct: Math.round((100 * earned) / rent),
    pay_per_work_vs_maintenance: { min: +(Math.min(...centsPerWork) / scaleRef).toFixed(2), max: +(Math.max(...centsPerWork) / scaleRef).toFixed(2) },
    opens_before_january: briefs.filter((b) => b.introduced_on < GAME.firstExistingContract).length,
    weekly_plan: plan,
  };
}

// ---------------------------------------------------------------- main
async function main() {
  const state = RESUME && existsSync(join(OUT, "run_state.json"))
    ? JSON.parse(readFileSync(join(OUT, "run_state.json"), "utf8"))
    : { runId: new Date().toISOString().replace(/[-:]/g, "").slice(0, 13), startedAt: new Date().toISOString(), base: BASE, stages: {} };
  saveState(state);
  say(`EOG Opening-era Work Crew run ${state.runId} against ${BASE}${RESUME ? " (resume)" : ""}`);

  const health = await api("GET", "/api/health").catch(() => null);
  say(`Paperclip health: ${health ? (health.status || "ok") : "endpoint not available, continuing"}`);
  const agents = await agentsByName();
  for (const s of STAGES) if (!agents[s.agentName]) throw new Error(`Agent not found in Paperclip: ${s.agentName}`);

  const outputs = {};
  for (const stage of STAGES) outputs[stage.key] = await runStage(stage, agents[stage.agentName], outputs, state);

  // Review gate. Valid JSON is not the same as an approved result.
  //   ACCEPT               -> candidate file, no open findings carried
  //   ACCEPT_WITH_CHANGES  -> candidate file, unresolved findings carried inside it
  //   REVISE               -> NOT approved: draft kept as evidence only, exit code 3
  const verdict = outputs.review.verdict;
  const final = outputs.review.briefs.map(({ research_basis, ...b }) => b);
  const finalProblems = briefProblems(final, 1);
  if (finalProblems.length) throw new Error("Final briefs failed the crew field/shape check: " + finalProblems.join("; "));
  const check = economyCheck(final);
  const unresolved = (outputs.review.findings || []).filter((f) => verdict !== "ACCEPT" || f.severity !== "LOW");
  const result = {
    game: "Evolution of Gaming", run_id: state.runId, finished_at: new Date().toISOString(),
    stages: Object.fromEntries(STAGES.map((s) => [s.key, { agent: s.agentName, issue: state.stages[s.key].identifier, via: state.stages[s.key].via, startedAt: state.stages[s.key].startedAt, finishedAt: state.stages[s.key].finishedAt }])),
    research: outputs.research, design: outputs.design, review: { verdict, findings: outputs.review.findings },
    orchestrator_checks: {
      field_shape: "PASS (crew-defined fields and ranges)",
      engine_compatibility: "PENDING (not checked against the game loader)",
      economy_scenario: check,
    },
  };

  if (verdict === "REVISE") {
    writeFileSync(join(OUT, "review_REVISE_draft_NOT_APPROVED.json"), JSON.stringify({
      status: "NOT APPROVED - reviewer verdict REVISE; draft kept as evidence only, do not load into the game",
      findings: outputs.review.findings, draft_briefs: final,
    }, null, 2));
    writeFileSync(join(OUT, "crew_result.json"), JSON.stringify({ ...result, outcome: "REVISE - not approved" }, null, 2));
    say(`Reviewer (${STAGES[2].agentName}) verdict REVISE: no candidate written. Draft and findings saved as evidence in output/review_REVISE_draft_NOT_APPROVED.json`);
    return 3;
  }

  const candidate = {
    version: 1,
    review_status: verdict === "ACCEPT" ? "accepted candidate - not yet merged into the game" : "candidate accepted with changes - unresolved findings below; not yet merged into the game",
    unresolved_findings: unresolved,
    payment_rule: "Payment and Data are awarded once, on completion. No material charges or deadlines. Ordinary assignment work; no additional skill bonus.",
    briefs: final,
  };
  writeFileSync(join(OUT, "freelance_briefs_opening_era.candidate.json"), JSON.stringify(candidate, null, 2));
  writeFileSync(join(OUT, "crew_result.json"), JSON.stringify({ ...result, outcome: `${verdict} - EOG-format content candidate` }, null, 2));
  say(`Done. Reviewer (${STAGES[2].agentName}) verdict ${verdict}. ${final.length} briefs written to output/freelance_briefs_opening_era.candidate.json (${unresolved.length} unresolved findings carried)`);
  say(`Field/shape check PASS; engine compatibility pending. Illustrative scenario (best pay-per-work job, whole repeats): ${check.scenario_rent_covered_pct}% of Nov–Dec rent; not a maximum, payout timing not modelled`);
  return 0;
}

main().then((code) => process.exit(code)).catch((e) => {
  // Graceful stop: everything finished so far is in output/run_state.json; rerun with --resume.
  const unreachable = /fetch failed|ECONNREFUSED/.test(String(e.message) + String(e.cause));
  say(`Stopped: ${unreachable ? `cannot reach Paperclip at ${BASE} (is the server running?)` : e.message}`);
  say("Partial progress is saved in output/run_state.json. Fix the cause and run: node eog_crew.mjs --resume");
  process.exit(e instanceof StageTimeout ? 2 : 1);
});
