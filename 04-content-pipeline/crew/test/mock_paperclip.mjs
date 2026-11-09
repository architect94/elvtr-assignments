// Test harness only: an in-memory stand-in for the Paperclip endpoints eog_content_pipeline.mjs uses.
// Fake agents answer with canned JSON so the orchestration (retrieve → research → write → validate loop →
// critic → REVISE loop → load gate → record) can be tested without waking real agents.
// Not the demonstration; the real run is against the live Paperclip server.
//
//   node test/mock_paperclip.mjs                      # :4100
//   MOCK_WRITER_BAD_FIRST=1   first writer output fails validation (January 1972, a library, a bad id)
//   MOCK_VERDICT=REVISE        critic says REVISE (MOCK_REVISE_TWICE=1 keeps saying it)
//   MOCK_LOAD_FAIL=1           load reports one failing suite
import { createServer } from "node:http";

const COMPANY = "eebc9bf8-78c6-4fcf-bf10-1ba0b3e38923";
const agents = ["Historical Researcher", "Content Pipeline Builder", "Editor (Content & UI)", "Build & Release Technician"].map((name, i) => ({ id: `agent-${i + 1}`, name }));
const issues = {}, docs = {}, comments = {}, runs = [];
let n = 400, writerCalls = 0, criticCalls = 0;

const research = { items: [
  { kind: "TV and radio repair", earliest_date: "1971-11-01", prerequisites: "soldering iron, bench meter", rationale: "Neighborhood electronics repair was common paid work.", source: "mock", confidence: "high" },
  { kind: "Contract programming on time-share", earliest_date: "1971-11-15", prerequisites: "client terminal time", rationale: "Small firms bought programming by the job.", source: "mock", confidence: "medium" },
  { kind: "Technical manual writing", earliest_date: "1971-11-01", prerequisites: "typewriter", rationale: "Equipment makers paid for manuals.", source: "mock", confidence: "medium" } ],
  period_notes: { what_the_founder_could_have_heard: "Trade talk of a coin-operated computer game being tested in bars.", garage_workshop: "bench, scope, parts bins", avoid_anachronisms: ["gamers", "audience", "console wars"], sources: ["mock"] },
  platforms_in_nov_1971: [{ id: "relay_cabinet", name: "Relay Cabinet", access_on_NA: "1971-11-01" }] };

const goodWrite = (profiles) => ({
  briefs: [
    { id: "contract.tv_repair_v1", title: "Fix a neighbor's TV", description: "Replace a tube, charge for the house call, pretend you knew it was the tube all along.", introduced_on: "1971-11-01", repeatable: true, art: "work", work: 7, cash_cents: 28000, data: 3, research_basis: "TV and radio repair" },
    { id: "contract.manual_writing_v1", title: "Write a service manual", description: "Turn an engineer's notes into a manual a human could follow.", introduced_on: "1971-11-01", repeatable: true, art: "letters", work: 14, cash_cents: 52000, data: 5, research_basis: "Technical manual writing" },
    { id: "contract.timeshare_job_v1", title: "Debug a payroll program", description: "Borrow a client's terminal time and find why everyone got paid twice.", introduced_on: "1971-11-15", repeatable: true, art: "work", work: 14, cash_cents: 60000, data: 6, research_basis: "Contract programming on time-share" },
    { id: "contract.bench_assembly_v1", title: "Assemble a batch of kits", description: "Forty identical boards. Your hands will know the order before your brain does.", introduced_on: "1971-12-01", repeatable: true, art: "work", work: 10, cash_cents: 38000, data: 2, research_basis: "TV and radio repair" } ],
  opening: { date: "1971-11-01", heading: "Your first studio", body: "November 1971. There's a rumor going around the electronics counter: somebody put a computer in a cabinet and people are feeding it quarters.\n\nMy uncle's letting me crash in his garage. A cot in the corner, a desk made from an old door, and a computer he rebuilt at the International Circuit Works workshop.\n\nI've got {cash} saved and a hunch that video games are going to be big. I'm going to make one.\n\nMy uncle says I'll get an education either way.", voice: "First-person founder journal; lightly rebellious 1971 tech optimism, without exaggerated period slang." },
  founder_openings: Object.fromEntries(Object.entries(profiles).map(([k, v]) => [k, { title: "A garage and a hunch", body: `November 1971. ${v.supporter.name} has cleared a corner of the garage. There's a cot, a desk made from an old door, and the rebuilt computer. I've heard the rumor about the cabinet game. I'm going to make one of my own.` }])),
  sources_used: ["retrieval: gdd §3", "research: TV and radio repair"] });

const badWrite = (profiles) => { const w = goodWrite(profiles); w.briefs[0].id = "bad id"; w.opening.body = w.opening.body.replace("November 1971", "January 1972"); w.founder_openings.founder_01.body += " The library can keep my books."; return w; };

function reply(res, code, body) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); }
function profilesFrom(desc) { const m = desc.match(/Profiles: (\{.*?\})\n/s); try { return JSON.parse(m[1]); } catch { return { founder_01: { supporter: { name: "Rafael Rivera" } } }; } }
function startRun(issue) {
  const run = { id: `run-${runs.length + 1}`, agentId: issue.assigneeAgentId, status: "running", createdAt: new Date().toISOString() };
  runs.unshift(run);
  setTimeout(() => {
    let out;
    if (issue.assigneeAgentId === "agent-1") out = research;
    if (issue.assigneeAgentId === "agent-2") { writerCalls++; const profiles = profilesFrom(issue.description); out = (process.env.MOCK_WRITER_BAD_FIRST === "1" && writerCalls === 1) ? badWrite(profiles) : goodWrite(profiles); }
    if (issue.assigneeAgentId === "agent-3") {
      criticCalls++;
      const draft = JSON.parse(issue.description.split("DRAFT (stage 2): ")[1].split("\n\nOUTPUT JSON SHAPE")[0]);
      const revise = process.env.MOCK_VERDICT === "REVISE" && (process.env.MOCK_REVISE_TWICE === "1" || criticCalls === 1);
      const v = revise ? "REVISE" : (process.env.MOCK_VERDICT === "ACCEPT" ? "ACCEPT" : "ACCEPT_WITH_CHANGES");
      out = { verdict: v, per_file: { briefs: v, opening: v, founder_openings: v }, findings: [{ severity: revise ? "MEDIUM" : "LOW", file: "opening", text: "mock finding", source: "gdd §3" }], voice_check: { high_stakes_line: "I'm going to make one.", ambient_line: "Replace a tube", verdict: "consistent" }, final: { briefs: draft.briefs, opening: draft.opening, founder_openings: draft.founder_openings } };
    }
    if (issue.assigneeAgentId === "agent-4") {
      const fail = process.env.MOCK_LOAD_FAIL === "1";
      out = { branch: "task/xal-225-content-pipeline", commit: "a".repeat(40), suites: ["test_garage_earned_routes", "test_founder_origins", "test_garage_story_closure", "audit_founder_openings"].map((name, i) => ({ name, checks: 40 + i, failures: fail && i === 1 ? 2 : 0, exit: fail && i === 1 ? 1 : 0, seconds: 3.2 })), not_proven: ["phone install"] };
    }
    let body = JSON.stringify(out);
    // MOCK_RAW_NEWLINES=1: the writer saves pretty JSON with real line breaks inside string values (what Codex did on XAL-228).
    if (process.env.MOCK_RAW_NEWLINES === "1" && issue.assigneeAgentId === "agent-2") body = JSON.stringify(out, null, 4).replace(/\\n\\n/g, "\n\n");
    docs[issue.id] = docs[issue.id] || {}; docs[issue.id]["crew-output"] = { key: "crew-output", body, updatedAt: new Date().toISOString() };
    issue.status = "done"; run.status = "succeeded"; run.finishedAt = new Date().toISOString();
  }, 1200);
}

createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const data = body ? JSON.parse(body) : {};
  const u = req.url;
  if (u === "/api/health") return reply(res, 200, { status: "ok (mock)" });
  if (u === `/api/companies/${COMPANY}/agents`) return reply(res, 200, agents);
  if (u === `/api/companies/${COMPANY}/heartbeat-runs`) return reply(res, 200, runs);
  if (u === `/api/companies/${COMPANY}/issues` && req.method === "POST") { const id = `issue-${++n}`; const issue = { id, identifier: `XAL-${n}`, ...data }; issues[id] = issue; startRun(issue); return reply(res, 201, issue); }
  let m;
  if ((m = u.match(/^\/api\/issues\/([^/]+)$/))) { const issue = issues[m[1]]; if (!issue) return reply(res, 404, { error: "not found" }); if (req.method === "PATCH") { Object.assign(issue, data); if (data.status === "todo") startRun(issue); } return reply(res, 200, issue); }
  if ((m = u.match(/^\/api\/issues\/([^/]+)\/documents\/([^/]+)$/))) { if (req.method === "PUT") { docs[m[1]] = docs[m[1]] || {}; docs[m[1]][m[2]] = { key: m[2], ...data, updatedAt: new Date().toISOString() }; return reply(res, 200, docs[m[1]][m[2]]); } const d = docs[m[1]]?.[m[2]]; return d ? reply(res, 200, d) : reply(res, 404, { error: "no document" }); }
  if ((m = u.match(/^\/api\/issues\/([^/]+)\/comments$/))) { if (req.method === "POST") { comments[m[1]] = comments[m[1]] || []; comments[m[1]].push({ id: `c${comments[m[1]].length + 1}`, body: data.body, createdAt: new Date().toISOString() }); return reply(res, 201, comments[m[1]].at(-1)); } return reply(res, 200, comments[m[1]] || []); }
  reply(res, 404, { error: `mock has no route for ${req.method} ${u}` });
}).listen(4100, () => console.log("mock Paperclip on :4100"));
