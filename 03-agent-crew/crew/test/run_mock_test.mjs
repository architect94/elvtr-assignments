// npm test: run the crew against the mock Paperclip in three scenarios and check the review gate.
// Proves the orchestration logic (routing, dropped-wake recovery, validation, verdict gate) without waking real agents.
//   1. ACCEPT_WITH_CHANGES + a dropped wake  -> exit 0, candidate file carries the unresolved finding
//   2. ACCEPT                                -> exit 0, candidate file, no LOW findings carried
//   3. REVISE                                -> exit 3, NO candidate file, draft kept and labelled NOT APPROVED
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const crewDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, env, opts = {}) => spawn(process.execPath, [cmd, ...args], { stdio: "inherit", env: { ...process.env, ...env }, ...opts });
const exitOf = (p) => new Promise((r) => p.on("exit", r));

async function scenario(name, mockEnv, check) {
  const work = mkdtempSync(join(tmpdir(), "eog-crew-test-"));
  copyFileSync(join(crewDir, "eog_crew.mjs"), join(work, "eog_crew.mjs"));
  const mock = run(join(crewDir, "test", "mock_paperclip.mjs"), [], mockEnv);
  await new Promise((r) => setTimeout(r, 800));
  const code = await exitOf(run(join(work, "eog_crew.mjs"), [], { PAPERCLIP_URL: "http://127.0.0.1:4100", POLL_SEC: "1", REWAKE_MIN: "0.05" }));
  mock.kill(); await exitOf(mock);
  const out = (f) => join(work, "output", f);
  const read = (f) => JSON.parse(readFileSync(out(f), "utf8"));
  const problems = check({ code, has: (f) => existsSync(out(f)), read });
  console.log(`${problems.length ? "FAIL" : "PASS"}  ${name}${problems.length ? "  -> " + problems.join("; ") : ""}`);
  return problems.length === 0;
}

const results = [
  await scenario("ACCEPT_WITH_CHANGES with a dropped wake", { MOCK_VERDICT: "ACCEPT_WITH_CHANGES", MOCK_DROP_FIRST_WAKE: "1" }, ({ code, has, read }) => {
    const p = [];
    if (code !== 0) p.push(`exit ${code}, expected 0`);
    if (!has("freelance_briefs_opening_era.candidate.json")) return p.concat("candidate file missing");
    const c = read("freelance_briefs_opening_era.candidate.json");
    if (!/with changes/.test(c.review_status)) p.push("review_status should say accepted with changes");
    if (c.unresolved_findings.length !== 1) p.push("unresolved finding not carried");
    if (has("review_REVISE_draft_NOT_APPROVED.json")) p.push("REVISE draft should not exist");
    if (!JSON.stringify(read("run_log.json")).includes("re-arming the assignment")) p.push("dropped wake was not re-armed");
    return p;
  }),
  await scenario("ACCEPT", { MOCK_VERDICT: "ACCEPT", MOCK_DROP_FIRST_WAKE: "0" }, ({ code, has, read }) => {
    const p = [];
    if (code !== 0) p.push(`exit ${code}, expected 0`);
    if (!has("freelance_briefs_opening_era.candidate.json")) return p.concat("candidate file missing");
    const c = read("freelance_briefs_opening_era.candidate.json");
    if (!/^accepted candidate/.test(c.review_status)) p.push("review_status should say accepted candidate");
    if (c.unresolved_findings.length !== 0) p.push("LOW findings should not be carried on ACCEPT");
    return p;
  }),
  await scenario("REVISE is not approved", { MOCK_VERDICT: "REVISE", MOCK_DROP_FIRST_WAKE: "0" }, ({ code, has, read }) => {
    const p = [];
    if (code !== 3) p.push(`exit ${code}, expected 3`);
    if (has("freelance_briefs_opening_era.candidate.json")) p.push("candidate file must NOT be written on REVISE");
    if (!has("review_REVISE_draft_NOT_APPROVED.json")) return p.concat("REVISE draft evidence missing");
    if (!/^NOT APPROVED/.test(read("review_REVISE_draft_NOT_APPROVED.json").status)) p.push("draft not labelled NOT APPROVED");
    if (!/REVISE/.test(read("crew_result.json").outcome)) p.push("crew_result outcome should record REVISE");
    return p;
  }),
];

const ok = results.every(Boolean);
console.log(ok ? `MOCK TESTS PASS (${results.length}/${results.length})` : `MOCK TESTS FAIL (${results.filter(Boolean).length}/${results.length} passed)`);
process.exit(ok ? 0 : 1);
