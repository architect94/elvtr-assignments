// npm test: run the pipeline against the mock Paperclip in five scenarios and check every gate.
// Uses a copy of the real game data (test/fixture-checkout) so the validator sees the loaders' true shapes.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, mkdirSync, cpSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CREW = resolve(HERE, "..");
const OUT = join(HERE, "mock-output"); // never the live run's output/
// Sources, in order: EOG_CHECKOUT, a game checkout three levels up (the game repo layout), or the pinned
// copy of the six source files in test/fixture-source (so the suite runs from the class repo on its own).
const SHIPPED = join(HERE, "fixture-source");
const CHECKOUT = process.env.EOG_CHECKOUT || (existsSync(resolve(CREW, "../../../source/data/opening_origin.json")) ? resolve(CREW, "../../..") : SHIPPED);
const FIXTURE = join(HERE, "fixture-checkout");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fixtureCheckout() {
  rmSync(FIXTURE, { recursive: true, force: true });
  for (const rel of ["source/data/freelance_briefs_v1.json", "source/data/opening_origin.json", "source/data/founder_origins_v1.json", "source/data/platform_catalogue_v1.json", "_shared/rules.md", "docs/gdd/class/final/gdd.txt"]) {
    const src = join(CHECKOUT, rel); if (!existsSync(src)) continue;
    mkdirSync(dirname(join(FIXTURE, rel)), { recursive: true }); cpSync(src, join(FIXTURE, rel));
  }
}
function run(cmd, args, env) { return new Promise((res) => { const p = spawn(cmd, args, { cwd: CREW, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let out = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("close", (code) => res({ code, out })); }); }
const results = [];
async function scenario(name, mockEnv, check) {
  rmSync(OUT, { recursive: true, force: true });
  const mock = spawn(process.execPath, [join(HERE, "mock_paperclip.mjs")], { env: { ...process.env, ...mockEnv }, stdio: "ignore" });
  await sleep(600);
  try {
    const r = await run(process.execPath, ["eog_content_pipeline.mjs"], { PAPERCLIP_URL: "http://127.0.0.1:4100", POLL_SEC: "1", REWAKE_MIN: "0.05", STAGE_TIMEOUT_MIN: "1", EOG_CHECKOUT: FIXTURE, EOG_OUT: OUT });
    const has = (f) => existsSync(join(OUT, f));
    const read = (f) => JSON.parse(readFileSync(join(OUT, f), "utf8"));
    let error = null; try { check({ code: r.code, has, read, out: r.out }); } catch (e) { error = e.message; }
    results.push({ name, code: r.code, pass: !error, error });
    console.log(`${error ? "FAIL" : "PASS"}  ${name} (exit ${r.code})${error ? "\n      " + error : ""}`);
    if (error) console.log(r.out.split("\n").slice(-12).join("\n"));
  } finally { mock.kill(); await sleep(200); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

fixtureCheckout();
await scenario("happy path: ACCEPT_WITH_CHANGES, load passes", {}, ({ code, has, read }) => {
  assert(code === 0, "exit code should be 0");
  assert(has("retrieval.json") && read("retrieval.json").sources.length >= 3, "retrieval.json should pin at least 3 sources");
  const r = read("crew_result.json"); assert(r.critic.verdict === "ACCEPT_WITH_CHANGES", "verdict");
  assert(has("files/freelance_briefs_v1.json") && has("files/opening_origin.json") && has("files/founder_origins_v1.json"), "three files written");
  const briefs = read("files/freelance_briefs_v1.json").briefs; assert(briefs.filter((b) => b.introduced_on < "1972-01-01").length === 4, "4 new November briefs prepended");
  const op = read("files/opening_origin.json"); assert(op.date === "1971-11-01" && !/librar/i.test(op.body) && op.manufacturer_id, "opening rewritten, other fields kept");
  const fo = read("files/founder_origins_v1.json"); const dec = JSON.parse(readFileSync(join(CREW, "decisions.json"), "utf8"));
  const kept = Array.isArray(dec.founder_openings) ? dec.founder_openings : Object.keys(fo.profiles);
  assert(kept.every((k) => /1971/.test(fo.profiles[k].opening.body)), "every founder opening in the roster updated");
  assert(Object.entries(fo.profiles).filter(([k]) => !kept.includes(k)).every(([, p]) => !/1971/.test(p.opening.body)), "profiles outside the roster untouched");
  assert(Object.keys(fo.profiles).length === 25, "no profile removed by the pipeline");
  assert(has("SHA256SUMS.txt") && r.load.commit.length === 40 && r.stages.write.retries === 0, "hashes, load commit, no retries");
});
await scenario("validator feeds errors back once, then accepts", { MOCK_WRITER_BAD_FIRST: "1" }, ({ code, read }) => {
  assert(code === 0, "exit code should be 0");
  const r = read("crew_result.json"); assert(r.stages.write.retries === 1, "one validation correction recorded");
  const log = read("run_log.json").map((l) => l.msg).join("\n"); assert(/sending them back, correction 1\/2/.test(log), "feedback comment sent");
});
await scenario("writer saves JSON with raw line breaks inside strings: repaired on read, no retry burned", { MOCK_RAW_NEWLINES: "1" }, ({ code, read }) => {
  assert(code === 0, "exit code should be 0");
  const r = read("crew_result.json"); assert(r.stages.write.retries === 0, "no correction needed");
  const log = read("run_log.json").map((l) => l.msg).join("\n"); assert(/read with a repair/.test(log), "repair logged");
  assert(/\n\n/.test(read("files/opening_origin.json").body), "paragraph breaks survive into the game file");
});
await scenario("critic REVISE once loops back to the writer", { MOCK_VERDICT: "REVISE" }, ({ code, read }) => {
  assert(code === 0, "exit code should be 0 after the revision");
  const log = read("run_log.json").map((l) => l.msg).join("\n"); assert(/REVISE; sending findings back to the writer once/.test(log), "revision loop logged");
});
await scenario("critic REVISE twice is not approved", { MOCK_VERDICT: "REVISE", MOCK_REVISE_TWICE: "1" }, ({ code, has }) => {
  assert(code === 3, "exit code should be 3");
  assert(has("critic_REVISE_draft_NOT_APPROVED.json") && !has("files/opening_origin.json"), "draft kept, no game files written");
});
await scenario("load failure is not approved", { MOCK_LOAD_FAIL: "1" }, ({ code, read }) => {
  assert(code === 3, "exit code should be 3");
  assert(/LOAD FAILED: test_founder_origins/.test(read("crew_result.json").outcome), "outcome names the failing suite");
});
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} scenarios passed`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
