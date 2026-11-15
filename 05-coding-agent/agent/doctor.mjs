#!/usr/bin/env node
// npm run doctor -- --root C:\eog\a4 — checks everything the live run needs, and prints nothing secret.
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
const i = process.argv.indexOf("--root"); const root = resolve(i > -1 ? process.argv[i + 1] : process.env.EOG_ROOT || ".");
const git = (...a) => { try { return execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim(); } catch { return null; } };
const rows = [];
const row = (name, ok, detail) => rows.push([ok ? "OK  " : "FIX ", name, detail]);
row("Node 18 or newer", Number(process.versions.node.split(".")[0]) >= 18, "node " + process.versions.node);
row("ANTHROPIC_API_KEY is set in this window", !!process.env.ANTHROPIC_API_KEY, process.env.ANTHROPIC_API_KEY ? "present (not shown)" : 'run:  $env:ANTHROPIC_API_KEY = "paste the key here"');
const godot = process.env.EOG_GODOT; const guess = ["C:\\eog\\godot452\\Godot_v4.5.2-stable_win64_console.exe", "C:\\eog\\godot\\Godot_v4.5.2-stable_win64_console.exe"].find((p) => existsSync(p));
row("EOG_GODOT points at the Godot console exe", !!godot && existsSync(godot), godot && existsSync(godot) ? godot : guess ? `run:  $env:EOG_GODOT = "${guess}"` : "set $env:EOG_GODOT to the full path of Godot_v4.5.2-stable_win64_console.exe");
row("The game checkout exists", existsSync(join(root, "source", "project.godot")), root);
row("It has the suite runner", existsSync(join(root, "tooling", "run_suite.mjs")), "tooling/run_suite.mjs (needs main from 9 Nov or later)");
row("No uncommitted changes to tracked files", git("status", "--porcelain", "--untracked-files=no") === "", git("status", "--porcelain", "--untracked-files=no") || "clean");
row("The project has been imported once", existsSync(join(root, "source", ".godot", "imported")), existsSync(join(root, "source", ".godot", "imported")) ? "yes" : "no: the first suite will take a few extra minutes");
for (const r of rows) console.log(r[0] + r[1].padEnd(46) + r[2]);
console.log(`\nBranch: ${git("rev-parse", "--abbrev-ref", "HEAD")} @ ${(git("rev-parse", "HEAD") || "").slice(0, 8)}`);
process.exit(rows.every((r) => r[0] === "OK  " || r[1].startsWith("The project has been imported")) ? 0 : 1);
