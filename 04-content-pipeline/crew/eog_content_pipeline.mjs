#!/usr/bin/env node
// Evolution of Gaming (EOG) — "Opening-era Content Pipeline"
// ELVTR Assignment #4: a dynamic content pipeline that reads the game's own design documents before it
// generates, produces three outputs the game actually loads, validates them deterministically, runs an
// independent critic against the retrieved sources, and proves the result loads in the engine.
//
// Built on the Assignment #3 crew (eog_crew_assignment3.reference.mjs): the same Paperclip transport
// (one issue per stage, output as an issue document), polling, re-arming dropped wakes, resumable state,
// and review gate. New here: a RETRIEVE stage that pins the sources with hashes, a VALIDATE stage with the
// real loader rules and a bounded error-feedback loop, a CRITIC with a per-file verdict, three content
// types instead of one, and a LOAD stage that runs the game's own test suites in a lane checkout.
//
//   0. retrieve  (code)    -> output/retrieval.json: every source the writer may use, with sha256
//   1. research  (Historical Researcher, Codex)   -> plausibility matrix + period notes for Nov–Dec 1971
//   2. write     (Content Pipeline Builder, Codex) -> three JSON files in the loaders' exact shapes
//   3. validate  (code)    -> deterministic checks; errors go back to the writer, at most 2 retries
//   4. critic    (Editor (Content & UI), Claude)   -> verdict per file against retrieval.json; REVISE loops once
//   5. load      (Build & Release Technician, Codex) -> lane B: copy files, run 4 suites headless, exact counts
//   6. record    (code)    -> output/*.json, SHA256SUMS.txt, crew_result.json
//
// Exit codes: 0 all three files accepted and loaded; 3 critic REVISE twice or load failed (drafts kept, not approved);
//             2 a stage timed out; 1 any other stop. Finished stages are kept for --resume.
// Usage:   EOG_CHECKOUT=<path to the game checkout> node eog_content_pipeline.mjs [--resume] [--skip-load]
//          Decisions Zach made on the hub go in ./decisions.json (see DECISIONS below) before a live run.
// Needs:   Node 18+. No npm packages, no keys. A live run needs the local Paperclip server with these agents.

import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.EOG_OUT ? resolve(process.env.EOG_OUT) : join(HERE, "output");
const BASE = (process.env.PAPERCLIP_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const COMPANY = process.env.PAPERCLIP_COMPANY || "eebc9bf8-78c6-4fcf-bf10-1ba0b3e38923";
const CHECKOUT = process.env.EOG_CHECKOUT ? resolve(process.env.EOG_CHECKOUT) : resolve(HERE, "../../..");
const STAGE_TIMEOUT_MIN = Number(process.env.STAGE_TIMEOUT_MIN || 40);
const POLL_SEC = Number(process.env.POLL_SEC || 20);
const REWAKE_MIN = Number(process.env.REWAKE_MIN || 4);
const MAX_VALIDATE_RETRIES = 2;
const DOC_KEY = "crew-output";
const RESUME = process.argv.includes("--resume");
const SKIP_LOAD = process.argv.includes("--skip-load");

// ---- Game facts the pipeline enforces (read from the checkout at retrieve time; these are the fallbacks)
const GAME = {
  opening: "1971-11-01",
  founderWorkPerWeek: 14,
  garageRentPerWeekCents: 33000,
  arts: ["work", "platforms", "letters"],
  suites: ["test_garage_earned_routes", "test_founder_origins", "test_garage_story_closure", "audit_founder_openings"],
};

// ---- Decisions Zach owns (answered on the hub; copied here so the run is reproducible)
const DECISIONS_PATH = join(HERE, "decisions.json");
const DECISIONS = existsSync(DECISIONS_PATH) ? JSON.parse(readFileSync(DECISIONS_PATH, "utf8")) : {
  overhead_cents_per_week: null,     // XAL-212 F2: 7000 (Table F4) or 42000 (checkout)
  crisis_vs_ordinary: null,          // XAL-212 F3: "accept-observe" | "change-ordinary" | "amend-table-g"
  first_cabinet_beat: null,          // XAL-220 F1: "cut" | "key-to-1972-venue-notice"
  founder_openings: null,            // "all" | "founder_01" | ["founder_01", ...] (the profiles kept in the roster)
};
const wantedFounders = (profiles) => Array.isArray(DECISIONS.founder_openings) ? DECISIONS.founder_openings : DECISIONS.founder_openings === "founder_01" ? ["founder_01"] : Object.keys(profiles || {});

// ---------------------------------------------------------------- logging / helpers
mkdirSync(OUT, { recursive: true });
const log = [];
function say(msg, extra) {
  const line = { at: new Date().toISOString(), msg, ...(extra ? { extra } : {}) };
  log.push(line);
  console.log(`[${line.at.slice(11, 19)}] ${msg}`);
  writeFileSync(join(OUT, "run_log.json"), JSON.stringify(log, null, 2));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
function saveState(s) { writeFileSync(join(OUT, "run_state.json"), JSON.stringify(s, null, 2)); }

// ---------------------------------------------------------------- Paperclip API (unchanged from #3)
async function api(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const agentsByName = async () => Object.fromEntries((await api("GET", `/api/companies/${COMPANY}/agents`)).map((a) => [a.name, a]));
const listRuns = async () => { const r = await api("GET", `/api/companies/${COMPANY}/heartbeat-runs`); return Array.isArray(r) ? r : r.runs || []; };
// Agents sometimes save JSON with raw line breaks or tabs inside string values (PowerShell-style pretty
// printing). That is the one flaw we repair on read; anything else is reported back to the agent.
const repairJson = (c) => c.replace(/"(?:[^"\\]|\\.)*"/gs, (m) => m.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t"));
function extractJson(text) {
  if (!text) return { parsed: null, error: "empty" };
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  let lastError = "no JSON object found";
  for (const c of [fenced && fenced[1], text]) {
    if (!c) continue;
    const start = c.indexOf("{"), end = c.lastIndexOf("}");
    if (start < 0 || end <= start) continue;
    const slice = c.slice(start, end + 1);
    try { return { parsed: JSON.parse(slice), error: null }; } catch (e) { lastError = e.message; }
    try { return { parsed: JSON.parse(repairJson(slice)), error: null, repaired: "raw line breaks or tabs inside strings were escaped" }; } catch (e) { lastError = e.message; }
  }
  return { parsed: null, error: lastError };
}
async function readStageOutput(issueId, sinceIso) {
  try {
    const doc = await api("GET", `/api/issues/${issueId}/documents/${DOC_KEY}`);
    const updated = doc && (doc.updatedAt || doc.latestRevision?.createdAt || "");
    if (!sinceIso || !updated || updated >= sinceIso) {
      const r = extractJson(doc && (doc.body ?? doc.content ?? doc.latestRevision?.body));
      if (r.parsed) return { parsed: r.parsed, via: "document", repaired: r.repaired };
      if (doc) return { parsed: null, via: "document", error: `the "${DOC_KEY}" document is not valid JSON: ${r.error}` };
    }
  } catch { /* not written yet */ }
  const cs = await api("GET", `/api/issues/${issueId}/comments`);
  const arr = (Array.isArray(cs) ? cs : cs.comments || []).filter((c) => c.authorAgentId && (!sinceIso || (c.createdAt || "") >= sinceIso));
  for (const c of arr.reverse()) { const r = extractJson(c.body); if (r.parsed) return { parsed: r.parsed, via: "comment", repaired: r.repaired }; }
  return null;
}

// ---------------------------------------------------------------- stage runner, with the validate-feedback loop
async function runStage(stage, agent, input, state) {
  const saved = state.stages[stage.key];
  if (saved?.output) { say(`${stage.label}: reusing finished output from issue ${saved.identifier}`); return saved.output; }
  let issue = saved?.issueId && saved.agent === agent.name ? await api("GET", `/api/issues/${saved.issueId}`) : null;
  if (!issue) {
    issue = await api("POST", `/api/companies/${COMPANY}/issues`, { title: `PIPELINE ${state.runId} · ${stage.title}`, status: "todo", priority: "high", assigneeAgentId: agent.id, description: stage.brief(input) });
    state.stages[stage.key] = { issueId: issue.id, identifier: issue.identifier, agent: agent.name, startedAt: new Date().toISOString(), retries: 0 };
    saveState(state);
    if (stage.attach) await stage.attach(issue.id, input);  // e.g. the load stage's files document
  }
  const st = state.stages[stage.key];
  say(`${stage.label}: ${issue.identifier} assigned to ${agent.name}`);
  const t0 = Date.now(); let lastWake = Date.now(); let sawRun = false; let since = st.feedbackAt || null;
  while (Date.now() - t0 < STAGE_TIMEOUT_MIN * 60000) {
    await sleep(POLL_SEC * 1000);
    const out = await readStageOutput(issue.id, since);
    if (out) {
      if (out.repaired) say(`${stage.label}: output read with a repair (${out.repaired})`);
      const problems = out.parsed ? stage.validate(out.parsed, input) : [out.error + ". Save the document as one plain JSON object: escape line breaks inside strings as \\n, no comments, no trailing commas."];
      if (problems.length === 0) {
        Object.assign(st, { output: out.parsed, finishedAt: new Date().toISOString(), via: out.via, repaired: out.repaired || null }); saveState(state);
        say(`${stage.label}: valid output received (${out.via}), ${stage.summary(out.parsed)}`);
        return out.parsed;
      }
      // Deterministic validation failed: send the exact errors back to the agent and re-arm, at most MAX_VALIDATE_RETRIES times.
      if (st.retries >= MAX_VALIDATE_RETRIES) throw new Error(`${stage.label}: output still invalid after ${MAX_VALIDATE_RETRIES} corrections: ${problems.slice(0, 8).join("; ")}`);
      st.retries++; st.feedbackAt = new Date().toISOString(); since = st.feedbackAt; saveState(state);
      say(`${stage.label}: output invalid (${problems.length} problems); sending them back, correction ${st.retries}/${MAX_VALIDATE_RETRIES}`, problems);
      await api("POST", `/api/issues/${issue.id}/comments`, { body: `VALIDATION FAILED (deterministic check by the pipeline, correction ${st.retries} of ${MAX_VALIDATE_RETRIES}). Fix every item and save the corrected JSON again as the "${DOC_KEY}" document:\n\n- ${problems.join("\n- ")}` });
      await api("PATCH", `/api/issues/${issue.id}`, { status: "backlog" });
      await api("PATCH", `/api/issues/${issue.id}`, { status: "todo" });
      lastWake = Date.now(); continue;
    }
    const runs = (await listRuns()).filter((r) => r.agentId === agent.id && r.createdAt >= st.startedAt);
    if (runs.find((r) => ["running", "queued"].includes(r.status))) { sawRun = true; lastWake = Date.now(); continue; }
    const failed = runs.find((r) => r.status === "failed");
    if (failed) say(`${stage.label}: agent run failed (${(failed.error || "").slice(0, 120)})`);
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

// ---------------------------------------------------------------- 0 · RETRIEVE (code): pin the sources
function retrieve() {
  // Game data comes from EOG_CHECKOUT (the live primary checkout). Docs that live only on other branches
  // (docs/gdd, _shared/rules.md) are read from this script's own checkout when the primary lacks them.
  const roots = [CHECKOUT, resolve(HERE, "../../..")];
  const read = (rel) => { for (const root of roots) { const p = join(root, rel); if (!existsSync(p)) continue; const text = readFileSync(p, "utf8"); return { path: rel, from: root === CHECKOUT ? "checkout" : "assignment worktree", sha256: sha256(text), bytes: text.length, text }; } return null; };
  const gdd = read("docs/gdd/class/final/gdd.txt");
  const section = (text, heading, limit = 6000) => { if (!text) return ""; const i = text.indexOf(heading); return i < 0 ? "" : text.slice(i, i + limit); };
  const briefs = read("source/data/freelance_briefs_v1.json");
  const opening = read("source/data/opening_origin.json");
  const founders = read("source/data/founder_origins_v1.json");
  const platforms = read("source/data/platform_catalogue_v1.json");
  const rules = read("_shared/rules.md");
  if (!briefs || !opening || !founders) throw new Error(`Retrieve: game data not found under ${CHECKOUT} (set EOG_CHECKOUT)`);
  if (!gdd) throw new Error("Retrieve: the class GDD (docs/gdd/class/final/gdd.txt) was not found in the checkout or this worktree; the pipeline does not generate without it");
  const platformsJson = platforms ? JSON.parse(platforms.text) : { products: [] };
  const products = (platformsJson.products || []).map((p) => ({ id: p.id, name: p.name, introduced_on: p.introduced_on, access_on_NA: p.access_on_by_region?.NA ?? null })).filter((p) => p.id);
  const foundersJson = JSON.parse(founders.text);
  const retrieval = {
    retrieved_at: new Date().toISOString(), checkout: CHECKOUT,
    sources: [gdd, briefs, opening, founders, platforms, rules].filter(Boolean).map(({ text, ...meta }) => meta),
    excerpts: {
      gdd_section_3_history: section(gdd?.text, "Section 3"),
      gdd_section_2_loop: section(gdd?.text, "Section 2", 4000),
      gdd_table_g_paid_work: section(gdd?.text, "Table G", 2500),
      rules_design_constants: section(rules?.text, "## Design constants", 3000),
      opening_voice: JSON.parse(opening.text).voice || "",
    },
    current: {
      briefs: JSON.parse(briefs.text).briefs,
      opening: JSON.parse(opening.text),
      founder_profiles: Object.fromEntries(Object.entries(foundersJson.profiles).map(([k, v]) => [k, { origin_id: v.origin_id, supporter: v.supporter, strength: v.strength, opening: v.opening }])),
      platforms: products.filter((p) => (p.introduced_on || "9999") <= "1973-12-31"),
    },
    decisions: DECISIONS,
  };
  writeFileSync(join(OUT, "retrieval.json"), JSON.stringify(retrieval, null, 2));
  say(`Retrieve: ${retrieval.sources.length} sources pinned with hashes; ${retrieval.current.briefs.length} existing briefs; ${Object.keys(retrieval.current.founder_profiles).length} founder profiles; ${retrieval.current.platforms.length} early platforms`);
  return retrieval;
}

// ---------------------------------------------------------------- the agent stages
const COMMON_RULES = (r) => `
RULES FOR THIS TASK (orchestrated pipeline run, not a pipeline handoff):
- Content only. Do not open a checkout, edit game files, run Godot or tests, or use git.
- Ground every item in the retrieved sources quoted in this brief; for historical facts the Historical Researcher may also use its accepted XAL-209 plausibility matrix and cited references (say which). No invented history; mark confidence honestly.
- Write your result as ONE JSON object in this issue's document with key "${DOC_KEY}"
  (PUT /api/issues/{this issue id}/documents/${DOC_KEY} with {"title":"Crew output","format":"markdown","body":"<the JSON>"}).
  If the document call fails, post the JSON in a \`\`\`json fenced block as a comment instead.
- If a comment titled VALIDATION FAILED appears on this issue, fix every listed item and save the JSON again.
- Do not reassign this issue or create follow-up issues; the pipeline routes the output. When saved, set status "done".
Game: Evolution of Gaming (EOG), a Godot studio-management game. The campaign opens ${GAME.opening} in a garage.
Zach's decisions for this run: ${JSON.stringify(r.decisions)}
Design constants (from _shared/rules.md):
${r.excerpts.rules_design_constants || "(not available in this checkout)"}`;

const STAGES = {
  research: {
    key: "research", label: "Stage 1 · Research", title: "Opening-era plausibility matrix and period notes (Nov–Dec 1971)", agentName: "Historical Researcher",
    brief: (i) => `${COMMON_RULES(i.retrieval)}

YOUR ROLE: Historical Researcher.
A) Paid work: 5–7 kinds of paid work a technology-minded founder in the US could plausibly get between 1971-11-01 and 1971-12-31. You may reuse your accepted XAL-209 plausibility matrix. For each: eligible date, prerequisites, rationale, source, confidence.
B) Period notes for the opening story: what such a founder in November 1971 could plausibly have heard about coin-operated computer games (rumors, trade talk, the first cabinets), what a garage workshop would hold, and three words or phrases that would be anachronistic (e.g. "gamers", "audience"). Cite sources.
C) Platforms: from the retrieved platform list, state which products exist in Nov 1971 and their access dates, so the writer does not contradict the data.

RETRIEVED SOURCES:
GDD §3 (history): ${i.retrieval.excerpts.gdd_section_3_history.slice(0, 3500)}
Early platforms in the data: ${JSON.stringify(i.retrieval.current.platforms)}

OUTPUT JSON SHAPE:
{"items":[{"kind":"...","earliest_date":"YYYY-MM-DD","prerequisites":"...","rationale":"...","source":"...","confidence":"high|medium|low"}],
 "period_notes":{"what_the_founder_could_have_heard":"...","garage_workshop":"...","avoid_anachronisms":["..."],"sources":["..."]},
 "platforms_in_nov_1971":[{"id":"...","name":"...","access_on_NA":"YYYY-MM-DD"}]}`,
    validate: (o) => {
      const p = [];
      if (!Array.isArray(o.items) || o.items.length < 3) p.push("items must be an array of at least 3");
      for (const [i, it] of (o.items || []).entries()) { if (!it.kind) p.push(`items[${i}].kind missing`); if (!isoDate(it.earliest_date)) p.push(`items[${i}].earliest_date not YYYY-MM-DD`); if (!it.source) p.push(`items[${i}].source missing`); }
      if (!o.period_notes || !o.period_notes.what_the_founder_could_have_heard) p.push("period_notes.what_the_founder_could_have_heard missing");
      if (!Array.isArray(o.period_notes?.avoid_anachronisms) || o.period_notes.avoid_anachronisms.length < 2) p.push("period_notes.avoid_anachronisms needs at least 2 entries");
      return p;
    },
    summary: (o) => `${o.items.length} work types, ${o.period_notes.avoid_anachronisms.length} anachronisms to avoid`,
  },
  write: {
    key: "write", label: "Stage 2 · Write", title: "Three loader-ready files: opening-era briefs, opening story, founder openings", agentName: "Content Pipeline Builder",
    brief: (i) => `${COMMON_RULES(i.retrieval)}

YOUR ROLE: Content Pipeline Builder (writer). Produce THREE outputs in the exact shapes the game loads. Structured JSON only; no prose outside fields.

1) briefs: 4–6 NEW freelance contract briefs opening between 1971-11-01 and 1971-12-31, schema of source/data/freelance_briefs_v1.json:
   {"id":"contract.<snake_case>_v1","title":"...","description":"...","introduced_on":"1971-MM-DD","repeatable":true|false,"art":"work|platforms|letters","work":<int 1-28>,"cash_cents":<int>,"data":<int 0-10>,"research_basis":"<research kind>"}
   Existing briefs (do not reuse ids; keep their scale): ${JSON.stringify(i.retrieval.current.briefs.map(({ id, work, cash_cents, introduced_on }) => ({ id, work, cash_cents, introduced_on })))}
   The founder does ${GAME.founderWorkPerWeek} work/week; garage overhead for this run is ${DECISIONS.overhead_cents_per_week != null ? "$" + (DECISIONS.overhead_cents_per_week / 100) + "/week" : "(undecided: use $330/week rent as the floor)"}. Target: a founder who takes paid work most weeks covers overhead and saves toward a first game (about $1,800) in roughly two months, but every week of paid work is a week not building; paid work must compete with building a game, not replace it. Titles and descriptions short, concrete, a little humorous.
2) opening: the opening story, replacing fields of source/data/opening_origin.json. Keep every field of the current file except these, which you rewrite: "date" (must be "${GAME.opening}"), "heading", "body", "voice". Direction (Zach, XAL-201): November 1971; rumors of a coin-op computer game and of this new thing called video gaming; humorous; the founder moves into the garage to tinker with tech, convinced video games will be big; NO library anywhere. Keep the "{cash}" placeholder in the body exactly once. First cabinet beat: ${DECISIONS.first_cabinet_beat ?? "(undecided)"}.
   Current opening (for the fields and the voice line): ${JSON.stringify({ heading: i.retrieval.current.opening.heading, body: i.retrieval.current.opening.body, voice: i.retrieval.current.opening.voice })}
3) founder_openings: for ${Array.isArray(DECISIONS.founder_openings) ? "the " + DECISIONS.founder_openings.length + " profiles listed (the roster Zach kept)" : DECISIONS.founder_openings === "founder_01" ? "founder_01 only" : "EVERY profile listed"}, a new {"title","body"} in the same voice and date as the opening, keeping each profile's supporter name, relationship and strength; placeholders {founder_name}, {studio_name}, {supporter_name} are allowed; no library anywhere; nothing that contradicts the opening.
   Profiles: ${JSON.stringify(Object.fromEntries(Object.entries(i.retrieval.current.founder_profiles).filter(([k]) => wantedFounders(i.retrieval.current.founder_profiles).includes(k)).map(([k, v]) => [k, { supporter: v.supporter, strength: v.strength, current_title: v.opening.title }])))}

RESEARCH (stage 1): ${JSON.stringify(i.research)}
GDD §2 (loop): ${i.retrieval.excerpts.gdd_section_2_loop.slice(0, 2500)}

OUTPUT JSON SHAPE:
{"briefs":[...],"opening":{"date":"...","heading":"...","body":"...","voice":"..."},"founder_openings":{"founder_01":{"title":"...","body":"..."},...},
 "sources_used":["retrieval path or research kind per item"]}`,
    validate: (o, i) => validateContent(o, i.retrieval),
    summary: (o) => `${o.briefs.length} briefs, opening ${o.opening.date}, ${Object.keys(o.founder_openings).length} founder openings`,
  },
  critic: {
    key: "critic", label: "Stage 3 · Critic", title: "Critic review of the three content files against the retrieved sources", agentName: process.env.REVIEWER_AGENT || "Editor (Content & UI)",
    brief: (i) => `${COMMON_RULES(i.retrieval)}

YOUR ROLE: critic (independent, read-only). The pipeline's deterministic checks already passed (schema, dates, ids, ranges, placeholders). Your job is judgment:
- Consistency with the sources below: dates, platforms, what a founder in Nov 1971 could know, no invented history, no anachronisms (the research lists some).
- Voice: compare one high-stakes line (the founder committing to the garage) and one ambient line (a brief description) against the opening's voice line; flag drift.
- Zach's direction: no library anywhere; humorous; garage move stays; first-cabinet beat handled per the decision.
Return a verdict PER FILE and an overall verdict. Fix small wording problems yourself in "final" (same shapes as the input); anything larger is a finding.

RETRIEVAL (sources and excerpts): ${JSON.stringify({ sources: i.retrieval.sources, excerpts: i.retrieval.excerpts })}
RESEARCH (stage 1): ${JSON.stringify(i.research)}
DRAFT (stage 2): ${JSON.stringify(i.write)}

OUTPUT JSON SHAPE:
{"verdict":"ACCEPT|ACCEPT_WITH_CHANGES|REVISE","per_file":{"briefs":"ACCEPT|ACCEPT_WITH_CHANGES|REVISE","opening":"...","founder_openings":"..."},
 "findings":[{"severity":"LOW|MEDIUM|HIGH","file":"briefs|opening|founder_openings","text":"...","source":"which retrieved source it contradicts"}],
 "voice_check":{"high_stakes_line":"...","ambient_line":"...","verdict":"..."},
 "final":{"briefs":[...],"opening":{...},"founder_openings":{...}}}`,
    validate: (o, i) => {
      const p = [];
      if (!["ACCEPT", "ACCEPT_WITH_CHANGES", "REVISE"].includes(o.verdict)) p.push("verdict must be ACCEPT, ACCEPT_WITH_CHANGES or REVISE");
      for (const f of ["briefs", "opening", "founder_openings"]) if (!["ACCEPT", "ACCEPT_WITH_CHANGES", "REVISE"].includes(o.per_file?.[f])) p.push(`per_file.${f} missing or invalid`);
      if (!Array.isArray(o.findings)) p.push("findings must be an array");
      if (o.verdict !== "REVISE") p.push(...validateContent(o.final || {}, i.retrieval).map((x) => "final." + x));
      return p;
    },
    summary: (o) => `verdict ${o.verdict} (${Object.values(o.per_file).join("/")}), ${o.findings.length} findings`,
  },
  load: {
    key: "load", label: "Stage 4 · Load", title: "Load check in lane B: copy the three files, run the four suites, report exact counts", agentName: "Build & Release Technician",
    brief: (i) => `LOAD CHECK (orchestrated pipeline run). Working directory: lane B (C:/eog/b). Create branch task/xal-225-content-pipeline from main.
Write these three files EXACTLY as given (they are complete files, not patches):
- source/data/freelance_briefs_v1.json
- source/data/opening_origin.json
- source/data/founder_origins_v1.json
File contents are in this issue's document "pipeline-files" (a JSON object whose keys are the three paths).
Then run, headless, Godot 4.5.2, from the lane root, each with isolated APPDATA:
${GAME.suites.map((s) => `  <engine> --headless --path source --script res://tests/${s}.gd -- --normal-test`).join("\n")}
Commit the three files on the branch (message "XAL-225 content pipeline: opening-era briefs, opening story, founder openings"). Do NOT merge, push or export an APK.
Report as ONE JSON object in this issue's document "${DOC_KEY}":
{"branch":"...","commit":"<40-char sha>","suites":[{"name":"...","checks":<int>,"failures":<int>,"exit":<int>,"seconds":<number>}],"not_proven":["..."]}
Counts must be exact; a timeout is reported as exit null with checks null, never as a pass. Then set this issue to done.`,
    attach: (issueId, i) => api("PUT", `/api/issues/${issueId}/documents/pipeline-files`, { title: "Pipeline files", format: "markdown", body: JSON.stringify(i.files) }),
    validate: (o) => {
      const p = [];
      if (!/^[0-9a-f]{40}$/.test(o.commit || "")) p.push("commit must be a 40-char sha");
      if (!Array.isArray(o.suites) || o.suites.length !== GAME.suites.length) p.push(`suites must list exactly ${GAME.suites.length} entries`);
      for (const s of o.suites || []) if (!GAME.suites.includes(s.name)) p.push(`unknown suite ${s.name}`);
      return p;
    },
    summary: (o) => `${o.commit.slice(0, 7)}: ${o.suites.map((s) => `${s.name} ${s.checks ?? "?"}/${s.failures ?? "?"} exit ${s.exit}`).join(", ")}`,
  },
};

// ---------------------------------------------------------------- 3 · VALIDATE (code): the loaders' rules
export function validateContent(o, r) {
  const p = [];
  const existingIds = new Set((r.current.briefs || []).map((b) => b.id));
  const platformFloor = (r.current.platforms || []).map((x) => x.access_on_NA || x.introduced_on).filter(Boolean).sort()[0] || GAME.opening;
  // briefs
  if (!Array.isArray(o.briefs) || o.briefs.length < 4 || o.briefs.length > 6) p.push("briefs must be an array of 4 to 6");
  const seen = new Set();
  for (const [i, b] of (o.briefs || []).entries()) {
    const at = `briefs[${i}]`;
    if (!/^contract\.[a-z0-9_]+_v\d+$/.test(b.id || "")) p.push(`${at}.id must look like contract.name_v1`);
    if (seen.has(b.id)) p.push(`${at}.id duplicated`); seen.add(b.id);
    if (existingIds.has(b.id)) p.push(`${at}.id collides with an existing brief`);
    for (const k of ["title", "description"]) if (!b[k] || typeof b[k] !== "string") p.push(`${at}.${k} missing`);
    if (!isoDate(b.introduced_on) || b.introduced_on < GAME.opening || b.introduced_on > "1971-12-31") p.push(`${at}.introduced_on must be between ${GAME.opening} and 1971-12-31`);
    if (typeof b.repeatable !== "boolean") p.push(`${at}.repeatable must be true/false`);
    if (!GAME.arts.includes(b.art)) p.push(`${at}.art must be one of ${GAME.arts.join(", ")}`);
    if (!Number.isInteger(b.work) || b.work < 1 || b.work > 28) p.push(`${at}.work must be an integer 1-28`);
    if (!Number.isInteger(b.cash_cents) || b.cash_cents < 5000 || b.cash_cents > 200000) p.push(`${at}.cash_cents must be an integer 5000-200000`);
    if (!Number.isInteger(b.data) || b.data < 0 || b.data > 10) p.push(`${at}.data must be an integer 0-10`);
    if (Number.isInteger(b.work) && Number.isInteger(b.cash_cents) && b.cash_cents / b.work > 65000 / 14 * 1.6) p.push(`${at} pays more than 1.6x the maintenance brief per unit of work`);
  }
  // opening
  const op = o.opening || {};
  if (op.date !== GAME.opening) p.push(`opening.date must be ${GAME.opening}`);
  for (const k of ["heading", "body", "voice"]) if (!op[k] || typeof op[k] !== "string") p.push(`opening.${k} missing`);
  if (typeof op.body === "string") {
    if ((op.body.match(/\{cash\}/g) || []).length !== 1) p.push("opening.body must contain {cash} exactly once");
    if (/librar/i.test(op.body) || /librar/i.test(op.heading || "")) p.push("opening mentions a library (forbidden)");
    if (/January 1972/i.test(op.body)) p.push("opening.body still says January 1972");
    if (!/November 1971|Nov(ember)?\.? 1971|1971/.test(op.body)) p.push("opening.body should place the founder in November 1971");
    if (op.body.length < 200 || op.body.length > 1600) p.push("opening.body length should be 200-1600 characters");
  }
  // founder openings
  const fo = o.founder_openings || {};
  const wanted = wantedFounders(r.current.founder_profiles);
  for (const k of wanted) {
    const f = fo[k]; const at = `founder_openings.${k}`;
    if (!f) { p.push(`${at} missing`); continue; }
    for (const key of ["title", "body"]) if (!f[key] || typeof f[key] !== "string") p.push(`${at}.${key} missing`);
    if (/librar/i.test((f.title || "") + (f.body || ""))) p.push(`${at} mentions a library (forbidden)`);
    if (/January 1972/i.test(f.body || "")) p.push(`${at}.body still says January 1972`);
    for (const m of (f.body || "").match(/\{[a-z_]+\}/g) || []) if (!["{founder_name}", "{studio_name}", "{supporter_name}", "{game_title}"].includes(m)) p.push(`${at}.body has unknown placeholder ${m}`);
    const sup = r.current.founder_profiles?.[k]?.supporter?.name;
    if (sup && f.body && !f.body.includes(sup) && !f.body.includes("{supporter_name}")) p.push(`${at}.body must name the supporter (${sup}) or use {supporter_name}`);
  }
  for (const k of Object.keys(fo)) if (!wanted.includes(k)) p.push(`founder_openings.${k} is not a profile in this run`);
  void platformFloor;
  return p;
}

// ---------------------------------------------------------------- 6 · RECORD (code): the three files the game loads
function assembleFiles(final, r) {
  const briefsFile = { ...JSON.parse(readFileSync(join(CHECKOUT, "source/data/freelance_briefs_v1.json"), "utf8")) };
  briefsFile.briefs = [...final.briefs.map(({ research_basis, ...b }) => b), ...briefsFile.briefs];
  const openingFile = { ...JSON.parse(readFileSync(join(CHECKOUT, "source/data/opening_origin.json"), "utf8")), date: final.opening.date, heading: final.opening.heading, body: final.opening.body, voice: final.opening.voice };
  const foundersFile = JSON.parse(readFileSync(join(CHECKOUT, "source/data/founder_origins_v1.json"), "utf8"));
  for (const [k, v] of Object.entries(final.founder_openings)) if (foundersFile.profiles[k]) foundersFile.profiles[k].opening = { title: v.title, body: v.body };
  const files = { "source/data/freelance_briefs_v1.json": briefsFile, "source/data/opening_origin.json": openingFile, "source/data/founder_origins_v1.json": foundersFile };
  mkdirSync(join(OUT, "files"), { recursive: true });
  const sums = [];
  for (const [rel, obj] of Object.entries(files)) { const text = JSON.stringify(obj, null, 2) + "\n"; const name = rel.split("/").pop(); writeFileSync(join(OUT, "files", name), text); sums.push(`${sha256(text)}  files/${name}`); }
  writeFileSync(join(OUT, "SHA256SUMS.txt"), sums.join("\n") + "\n");
  void r;
  return files;
}

// ---------------------------------------------------------------- main
async function main() {
  const state = RESUME && existsSync(join(OUT, "run_state.json")) ? JSON.parse(readFileSync(join(OUT, "run_state.json"), "utf8"))
    : { runId: new Date().toISOString().replace(/[-:]/g, "").slice(0, 13), startedAt: new Date().toISOString(), base: BASE, checkout: CHECKOUT, stages: {} };
  saveState(state);
  say(`EOG Opening-era Content Pipeline run ${state.runId} against ${BASE}${RESUME ? " (resume)" : ""}`);
  const undecided = Object.entries(DECISIONS).filter(([, v]) => v === null).map(([k]) => k);
  if (undecided.length) say(`WARNING: decisions still open: ${undecided.join(", ")} (the writer is told; the run is a draft until they are answered)`);

  const retrieval = retrieve();
  const health = await api("GET", "/api/health").catch(() => null);
  say(`Paperclip health: ${health ? (health.status || "ok") : "endpoint not available, continuing"}`);
  const agents = await agentsByName();
  for (const s of Object.values(STAGES)) if (!agents[s.agentName] && !(s.key === "load" && SKIP_LOAD)) throw new Error(`Agent not found in Paperclip: ${s.agentName}`);

  const ctx = { retrieval };
  ctx.research = await runStage(STAGES.research, agents[STAGES.research.agentName], ctx, state);
  ctx.write = await runStage(STAGES.write, agents[STAGES.write.agentName], ctx, state);
  ctx.critic = await runStage(STAGES.critic, agents[STAGES.critic.agentName], ctx, state);
  if (ctx.critic.verdict === "REVISE" && !state.revised) {
    // One bounded loop: the writer gets the critic's findings and tries again; a second REVISE stops.
    say(`Critic verdict REVISE; sending findings back to the writer once`, ctx.critic.findings);
    state.revised = true; delete state.stages.write; delete state.stages.critic; saveState(state);
    ctx.revision_findings = ctx.critic.findings;
    const w = STAGES.write; const withFindings = { ...w, brief: (i) => w.brief(i) + `\n\nCRITIC FINDINGS TO FIX (previous draft was REVISE):\n${JSON.stringify(i.revision_findings, null, 1)}` };
    ctx.write = await runStage(withFindings, agents[w.agentName], ctx, state);
    ctx.critic = await runStage(STAGES.critic, agents[STAGES.critic.agentName], ctx, state);
  }
  const verdict = ctx.critic.verdict;
  const result = { game: "Evolution of Gaming", assignment: 4, run_id: state.runId, finished_at: null, checkout: CHECKOUT, decisions: DECISIONS,
    stages: Object.fromEntries(Object.entries(state.stages).map(([k, s]) => [k, { agent: s.agent, issue: s.identifier, via: s.via, retries: s.retries || 0, startedAt: s.startedAt, finishedAt: s.finishedAt }])),
    retrieval: { sources: retrieval.sources }, research: ctx.research, critic: { verdict, per_file: ctx.critic.per_file, findings: ctx.critic.findings, voice_check: ctx.critic.voice_check } };
  if (verdict === "REVISE") {
    writeFileSync(join(OUT, "critic_REVISE_draft_NOT_APPROVED.json"), JSON.stringify({ status: "NOT APPROVED - critic verdict REVISE twice; draft kept as evidence only, do not load into the game", findings: ctx.critic.findings, draft: ctx.write }, null, 2));
    writeFileSync(join(OUT, "crew_result.json"), JSON.stringify({ ...result, finished_at: new Date().toISOString(), outcome: "REVISE - not approved" }, null, 2));
    say("Critic said REVISE twice: nothing written for the game. Draft and findings saved as evidence.");
    return 3;
  }
  const files = assembleFiles(ctx.critic.final, retrieval);
  say(`Three files assembled and hashed (output/files, SHA256SUMS.txt)`);
  let load = null;
  if (!SKIP_LOAD) {
    ctx.files = files;  // the load stage attaches these to its issue as the "pipeline-files" document
    load = await runStage(STAGES.load, agents[STAGES.load.agentName], ctx, state);
    result.load = load;
    const failed = load.suites.filter((s) => s.exit !== 0 || (s.failures ?? 1) !== 0);
    if (failed.length) {
      writeFileSync(join(OUT, "crew_result.json"), JSON.stringify({ ...result, finished_at: new Date().toISOString(), outcome: `LOAD FAILED: ${failed.map((s) => s.name).join(", ")}` }, null, 2));
      say(`Load check failed on ${failed.map((s) => s.name).join(", ")}; files kept in output/files, not approved`);
      return 3;
    }
  }
  writeFileSync(join(OUT, "crew_result.json"), JSON.stringify({ ...result, finished_at: new Date().toISOString(), outcome: `${verdict} - three loader-ready files${load ? ` loaded at ${load.commit.slice(0, 7)}` : " (load skipped)"}` }, null, 2));
  say(`Done. Critic ${verdict}; ${ctx.critic.findings.length} findings; ${load ? `loaded on ${load.branch} @ ${load.commit.slice(0, 7)}` : "load stage skipped"}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then((code) => process.exit(code)).catch((e) => {
    const unreachable = /fetch failed|ECONNREFUSED/.test(String(e.message) + String(e.cause));
    say(`Stopped: ${unreachable ? `cannot reach Paperclip at ${BASE} (is the server running?)` : e.message}`);
    say("Partial progress is saved in output/run_state.json. Fix the cause and run: node eog_content_pipeline.mjs --resume");
    process.exit(e instanceof StageTimeout ? 2 : 1);
  });
}
