// Test harness only: a tiny in-memory stand-in for the Paperclip endpoints eog_crew.mjs uses.
// Fake agents answer with canned JSON so the orchestration logic (routing, polling, validation,
// re-arming a dropped wake, resume) can be tested without waking real agents.
// It is NOT the demonstration; the real run is against the live Paperclip server.
//
//   node test/mock_paperclip.mjs            # listens on :4100
//   PAPERCLIP_URL=http://127.0.0.1:4100 POLL_SEC=1 REWAKE_MIN=0.05 node eog_crew.mjs
import { createServer } from "node:http";

const COMPANY = "eebc9bf8-78c6-4fcf-bf10-1ba0b3e38923";
const agents = ["Historical Researcher", "Economy & Balance Analyst", "Editor (Content & UI)", "Chief of Staff"].map((name, i) => ({ id: `agent-${i + 1}`, name }));
const issues = {}, docs = {}, comments = {}, runs = [];
let n = 300;
const DROP_FIRST_WAKE = process.env.MOCK_DROP_FIRST_WAKE !== "0"; // simulate Paperclip dropping the first wake on stage 2
let dropped = false;

const canned = {
  "agent-1": { items: [
    { kind: "TV and radio repair", earliest_date: "1971-11-01", prerequisites: "soldering iron, bench meter", rationale: "Neighborhood electronics repair was common paid work.", source: "mock", confidence: "high" },
    { kind: "Contract programming on time-share", earliest_date: "1971-11-15", prerequisites: "time-share terminal access via a client", rationale: "Small firms bought programming by the job.", source: "mock", confidence: "medium" },
    { kind: "Technical manual writing", earliest_date: "1971-11-01", prerequisites: "typewriter", rationale: "Equipment makers paid for manuals.", source: "mock", confidence: "medium" } ] },
  "agent-2": { briefs: [
    { id: "contract.tv_repair_v1", title: "Fix a neighbor's TV", description: "Replace a tube, charge for the house call, pretend you knew it was the tube all along.", introduced_on: "1971-11-01", repeatable: true, art: "work", work: 7, cash_cents: 28000, data: 3, research_basis: "TV and radio repair" },
    { id: "contract.manual_writing_v1", title: "Write a service manual", description: "Turn an engineer's notes into a manual a human could follow.", introduced_on: "1971-11-01", repeatable: true, art: "letters", work: 14, cash_cents: 52000, data: 5, research_basis: "Technical manual writing" },
    { id: "contract.timeshare_job_v1", title: "Debug a payroll program", description: "Borrow a client's terminal time and find why everyone got paid twice.", introduced_on: "1971-11-15", repeatable: true, art: "work", work: 14, cash_cents: 60000, data: 6, research_basis: "Contract programming on time-share" } ],
    affordability_note: "mock" },
};

function reply(res, code, body) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); }
function startRun(issue) {
  if (issue.assigneeAgentId === "agent-2" && DROP_FIRST_WAKE && !dropped) { dropped = true; console.log("mock: dropping first wake for", issue.identifier); return; }
  const run = { id: `run-${runs.length + 1}`, agentId: issue.assigneeAgentId, status: "running", createdAt: new Date().toISOString() };
  runs.unshift(run);
  setTimeout(() => {
    let out = canned[issue.assigneeAgentId];
    if (issue.assigneeAgentId === "agent-3" && process.env.MOCK_EDITOR_DOWN === "1") { run.status = "failed"; run.error = "Reconnect or validate the selected AI account"; return; }
    if (issue.assigneeAgentId === "agent-3" || issue.assigneeAgentId === "agent-4") {
      const design = JSON.parse(issue.description.split("DESIGN (stage 2): ")[1].split("\n")[0]);
      out = { verdict: process.env.MOCK_VERDICT || "ACCEPT_WITH_CHANGES", findings: [{ severity: process.env.MOCK_VERDICT === "REVISE" ? "MEDIUM" : "LOW", text: "mock finding" }], briefs: design.briefs.map(({ research_basis, ...b }) => b) };
    }
    docs[issue.id] = { key: "crew-output", body: JSON.stringify(out) };
    issue.status = "done"; run.status = "succeeded"; run.finishedAt = new Date().toISOString();
  }, 1500);
}

createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const data = body ? JSON.parse(body) : {};
  const u = req.url;
  if (u === "/api/health") return reply(res, 200, { status: "ok (mock)" });
  if (u === `/api/companies/${COMPANY}/agents`) return reply(res, 200, agents);
  if (u === `/api/companies/${COMPANY}/heartbeat-runs`) return reply(res, 200, runs);
  if (u === `/api/companies/${COMPANY}/issues` && req.method === "POST") {
    const id = `issue-${++n}`; const issue = { id, identifier: `XAL-${n}`, ...data };
    issues[id] = issue; startRun(issue); return reply(res, 201, issue);
  }
  let m;
  if ((m = u.match(/^\/api\/issues\/([^/]+)$/))) {
    const issue = issues[m[1]]; if (!issue) return reply(res, 404, { error: "not found" });
    if (req.method === "PATCH") { Object.assign(issue, data); if (data.status === "todo") startRun(issue); }
    return reply(res, 200, issue);
  }
  if ((m = u.match(/^\/api\/issues\/([^/]+)\/documents\/([^/]+)$/))) return docs[m[1]] ? reply(res, 200, docs[m[1]]) : reply(res, 404, { error: "no document" });
  if ((m = u.match(/^\/api\/issues\/([^/]+)\/comments$/))) return reply(res, 200, comments[m[1]] || []);
  reply(res, 404, { error: "API route not found" });
}).listen(4100, () => console.log("mock Paperclip on http://127.0.0.1:4100"));
