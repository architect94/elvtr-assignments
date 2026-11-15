// npm test — proves the scaffold end to end with no key and no Godot:
// gap detection, ranking, allowlist refusal, the feedback loop (attempt 1 is wrong on purpose), and restore-on-failure.
import { cpSync, mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { rank, workOn, allowed } from "../loop.mjs";
import { detectGaps, openGaps } from "../gaps.mjs";
import { parseReply, buildPrompt } from "../coder.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  → " + JSON.stringify(got)}`); };
const fresh = () => { const d = mkdtempSync(join(tmpdir(), "a5-")); cpSync(join(HERE, "fixture-project"), d, { recursive: true }); return d; };
const quiet = () => {};

const task = { id: "format-money", title: "Add format(cents)", why: "receipts print raw cents", player_impact: 3, blocks_loop: true, effort: 1, risk: 1, deps: [],
  allowlist: ["src/receipt.js"], checks: [{ type: "file_contains", path: "src/receipt.js", pattern: "export function format" }, { type: "command", cmd: "node test/receipt_test.mjs", timeout_s: 30 }] };
const later = { ...task, id: "later", blocks_loop: false, deps: ["format-money"] };
const doneTask = { id: "has-total", title: "total exists", why: "", player_impact: 1, blocks_loop: false, effort: 1, risk: 1, deps: [], allowlist: [], checks: [{ type: "file_contains", path: "src/receipt.js", pattern: "export function total" }] };
const simpleScore = (t) => t.player_impact + (t.blocks_loop ? 5 : 0) - t.effort; // stand-in; the real one is Zach's priority.mjs

const base = readFileSync(join(HERE, "fixture-project/src/receipt.js"), "utf8");
const wrongPad = base + "\nexport function format(cents) { return '$' + Math.floor(cents / 100) + '.' + (cents % 100); }\n"; // format(5) → "$0.5"
const right = base + "\nexport function format(cents) { return '$' + Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2, '0'); }\n";

// 1. gaps
{ const root = fresh(); const g = openGaps(detectGaps(root, task));
  check("gap detection finds both unmet checks", g.length === 2, g.map((x) => x.detail));
  check("a finished task has no gaps", openGaps(detectGaps(root, doneTask)).length === 0);
  rmSync(root, { recursive: true, force: true }); }
// 2. ranking
{ const root = fresh(); const r = rank(root, { tasks: [later, doneTask, task] }, simpleScore, { daysLeft: 3, attempts: {} });
  check("ranking: done tasks drop out, blocked tasks sink, top task is the unblocked one", r.done.has("has-total") && r.open[0].task.id === "format-money" && r.open[1].score === null && r.open[1].blockedBy[0] === "format-money", r.open.map((o) => [o.task.id, o.score]));
  rmSync(root, { recursive: true, force: true }); }
// 3. allowlist
check("allowlist: globs match, escapes do not", allowed("source/scripts/main.gd", ["source/scripts/*.gd"]) && allowed("evidence/a/b/c.json", ["evidence/**"]) && !allowed("source/data/x.json", ["source/scripts/*.gd"]) && !allowed("../outside.js", ["**"]) && !allowed("/etc/passwd", ["**"]));
// 4. the loop: wrong first, feedback, right second
{ const root = fresh(); const seen = []; const ev = join(root, "evidence");
  const coder = async ({ feedback, attempt }) => { seen.push(feedback); return attempt === 1 ? { files: [{ path: "src/receipt.js", content: wrongPad }, { path: "test/receipt_test.mjs", content: "console.log('cheat')" }], notes: "first try" } : { edits: [attempt === 2 ? { path: "src/receipt.js", find: "nowhere in the file", replace: "x" } : { path: "src/receipt.js", find: "(cents % 100)", replace: "String(cents % 100).padStart(2, '0')" }], files: [], notes: "pad the cents" }; };
  const rec = await workOn({ root, task, coder, maxIter: 3, evidenceDir: ev, log: quiet });
  check("loop: a find that does not match is reported, not guessed; an exact edit passes on the next attempt", rec.pass && rec.attempts === 3 && rec.iterations[1].edit_problems.length === 1 && /appears 0 times/.test(seen[2]), rec.iterations.map((i) => [i.pass, i.edit_problems]));
  check("loop: attempt 1's failure text is fed back to the coder", seen[0] === "" && /\$0\.5|wanted \$0\.05/.test(seen[1]), seen);
  check("loop: a write outside the allowlist is refused and reported", rec.iterations[0].refused[0] === "test/receipt_test.mjs" && /outside the allowlist/.test(seen[1]) && !readFileSync(join(root, "test/receipt_test.mjs"), "utf8").includes("cheat"));
  check("loop: receipt written with every attempt", existsSync(join(ev, "format-money.json")) && JSON.parse(readFileSync(join(ev, "format-money.json"), "utf8")).iterations.length === 3);
  check("after a pass the task has no gaps", openGaps(detectGaps(root, task)).length === 0);
  rmSync(root, { recursive: true, force: true }); }
// 5. never passes → files restored
{ const root = fresh(); const rec = await workOn({ root, task, coder: async () => ({ files: [{ path: "src/receipt.js", content: wrongPad }], notes: "" }), maxIter: 2, log: quiet });
  check("loop: gives up after max attempts and restores the files", !rec.pass && rec.attempts === 2 && readFileSync(join(root, "src/receipt.js"), "utf8") === base, rec.attempts);
  rmSync(root, { recursive: true, force: true }); }
// 6. coder plumbing
{ const p = parseReply('Here you go:\n```json\n{"files":[{"path":"a.js","content":"x"}],"edits":[{"path":"b.js","find":"q","replace":"r"}],"notes":"n"}\n```');
  let threw = false; try { parseReply("no json here"); } catch { threw = true; }
  const prompt = buildPrompt({ task, files: [{ path: "src/receipt.js", content: base }], feedback: "boom", attempt: 2 });
  check("coder: reply parsing and prompt carry the task, the allowlist and the feedback", p.files[0].path === "a.js" && p.edits[0].find === "q" && threw && prompt.includes("src/receipt.js") && prompt.includes("boom") && prompt.includes("format-money")); }

console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
