#!/usr/bin/env node
// loop.mjs — the iteration loop: detect gaps → score → pick one → write code → check → feed failures back → repeat.
//
//   node loop.mjs --plan                       rank the open tasks and stop (no code written, no key needed)
//   node loop.mjs --root C:\eog\a4             close the top-ranked gap in that checkout (needs ANTHROPIC_API_KEY)
//   node loop.mjs --root <dir> --task <id>     work on one named task
//   options: --backlog backlog.json  --max-iter 3  --evidence ../evidence/<run>
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { detectGaps, openGaps } from "./gaps.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

// "source/scripts/*.gd", "evidence/**", or an exact path
export function allowed(path, globs) {
  const p = path.replace(/\\/g, "/");
  if (p.startsWith("/") || p.split("/").includes("..")) return false;
  return globs.some((g) => {
    const re = new RegExp("^" + g.split("**").map((s) => s.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*") + "$");
    return re.test(p);
  });
}

export function rank(root, backlog, score, ctx, opts = {}) {
  const rows = backlog.tasks.map((task) => ({ task, gaps: openGaps(detectGaps(root, task, opts)) }));
  const done = new Set(rows.filter((r) => r.gaps.length === 0).map((r) => r.task.id));
  const full = { ...ctx, done };
  const open = rows.filter((r) => r.gaps.length > 0).map((r) => ({ ...r, blockedBy: (r.task.deps || []).filter((d) => !done.has(d)) }));
  for (const r of open) r.score = r.blockedBy.length ? null : score(r.task, full);
  open.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.task.id.localeCompare(b.task.id));
  return { open, done, ctx: full };
}

export async function workOn({ root, task, coder, maxIter = 3, evidenceDir, log = console.log }) {
  const readable = [...new Set([...(task.read || []), ...task.allowlist.filter((g) => !g.includes("*"))])];
  const snapshot = new Map(); // path → original content (null = did not exist), for restoring a failed run
  const iterations = [];
  let feedback = "";
  for (let attempt = 1; attempt <= maxIter; attempt++) {
    const files = readable.map((p) => ({ path: p, content: existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null }));
    const rec = { attempt, started: new Date().toISOString(), wrote: [], refused: [] };
    let out;
    try { out = await coder({ task, files, feedback, attempt }); }
    catch (e) { rec.error = String(e.message || e); feedback = "The code-writing step failed: " + rec.error; iterations.push(rec); log(`  attempt ${attempt}: coder error — ${rec.error}`); continue; }
    rec.notes = out.notes; rec.model = out.model; rec.usage = out.usage;
    const problems = [];
    const keep = (p) => { const abs = join(root, p); if (!snapshot.has(p)) snapshot.set(p, existsSync(abs) ? readFileSync(abs, "utf8") : null); return abs; };
    for (const e of out.edits || []) {
      if (!allowed(e.path, task.allowlist)) { rec.refused.push(e.path); continue; }
      const abs = join(root, e.path);
      if (!existsSync(abs)) { problems.push(`Edit to ${e.path}: the file does not exist. Create it with "files".`); continue; }
      const cur = readFileSync(abs, "utf8"), n = cur.split(e.find).length - 1;
      if (n !== 1) { problems.push(`Edit to ${e.path}: the "find" text appears ${n} times, it must appear exactly once. It began: ${JSON.stringify(e.find.slice(0, 120))}`); continue; }
      keep(e.path); writeFileSync(abs, cur.replace(e.find, () => e.replace)); rec.wrote.push(e.path);
    }
    for (const f of out.files || []) {
      if (!allowed(f.path, task.allowlist)) { rec.refused.push(f.path); continue; }
      const abs = keep(f.path); mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, f.content); rec.wrote.push(f.path);
    }
    rec.edit_problems = problems;
    const results = detectGaps(root, task);
    rec.checks = results.map((r) => ({ check: r.check, ok: r.ok, detail: r.detail.slice(0, 1500) }));
    const failing = openGaps(results);
    rec.pass = failing.length === 0 && rec.refused.length === 0 && problems.length === 0;
    iterations.push(rec);
    log(`  attempt ${attempt}: wrote ${rec.wrote.length} change(s), ${results.length - failing.length}/${results.length} checks pass${rec.refused.length ? `, refused ${rec.refused.join(", ")}` : ""}`);
    if (rec.pass) break;
    feedback = [...problems, ...failing.map((r) => r.detail), ...rec.refused.map((p) => `You tried to write ${p}, which is outside the allowlist. It was not written.`)].join("\n\n");
  }
  const pass = iterations.at(-1)?.pass === true;
  if (!pass) for (const [p, original] of snapshot) { const abs = join(root, p); if (original == null) rmSync(abs, { force: true }); else writeFileSync(abs, original); }
  const receipt = { task: task.id, title: task.title, pass, attempts: iterations.length, restored_on_failure: !pass, files_changed: pass ? [...snapshot.keys()] : [], iterations };
  if (evidenceDir) { mkdirSync(evidenceDir, { recursive: true }); writeFileSync(join(evidenceDir, `${task.id}.json`), JSON.stringify(receipt, null, 2) + "\n"); }
  return receipt;
}

async function main() {
  const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
  const backlog = JSON.parse(readFileSync(resolve(HERE, arg("--backlog", "backlog.json")), "utf8"));
  const root = resolve(arg("--root", process.env.EOG_ROOT || "."));
  const planOnly = process.argv.includes("--plan");
  const { priority_score } = await import(pathToFileURL(join(HERE, "priority.mjs")).href);
  const daysLeft = Math.max(0, Math.ceil((new Date(backlog.deadline) - new Date()) / 86400000));
  const { open, done } = rank(root, backlog, priority_score, { daysLeft, deadline: backlog.deadline, attempts: {} }, { skipCommands: planOnly });
  console.log(`Goal: ${backlog.goal}\nProject: ${root}\n${done.size} done, ${open.length} open, ${daysLeft} day(s) left\n`);
  for (const r of open) console.log(`${r.score == null ? " blocked" : r.score.toFixed(2).padStart(8)}  ${r.task.id.padEnd(26)} ${r.gaps.length} gap(s)${r.blockedBy.length ? "  waits on " + r.blockedBy.join(", ") : ""}`);
  if (planOnly) return;
  const wanted = arg("--task");
  const pick = wanted ? open.find((r) => r.task.id === wanted) : open.find((r) => r.score != null);
  if (!pick) { console.log(wanted ? `\n${wanted} is not an open task.` : "\nNothing open that is not blocked."); return; }
  console.log(`\nWorking on ${pick.task.id}: ${pick.task.title}`);
  const { anthropicCoder } = await import("./coder.mjs");
  if (existsSync(join(root, ".git"))) { const { execFileSync } = await import("node:child_process"); const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: root, encoding: "utf8" }).split("\n").filter((l) => l.trim() && !l.slice(3).replace(/^"/, "").startsWith("evidence/")).join("\n"); if (dirty) { console.error("\nThe checkout has uncommitted changes. Commit or stash them first, so the agent's work is the only diff:\n" + dirty); process.exit(2); } }
  const run = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const receipt = await workOn({ root, task: pick.task, coder: anthropicCoder(), maxIter: Number(arg("--max-iter", 3)), evidenceDir: resolve(HERE, arg("--evidence", join("..", "evidence", run))) });
  console.log(receipt.pass ? `\nPASS in ${receipt.attempts} attempt(s). Changed: ${receipt.files_changed.join(", ")}` : `\nNOT DONE after ${receipt.attempts} attempt(s). Files restored to how they were.`);
  process.exit(receipt.pass ? 0 : 1);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
