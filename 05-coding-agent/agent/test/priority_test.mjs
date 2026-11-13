// npm run test:priority — red until Zach writes priority_score() in ../priority.mjs.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const backlog = JSON.parse(readFileSync(join(HERE, "..", "backlog.json"), "utf8"));
const { priority_score } = await import("../priority.mjs");
const ctx = () => ({ daysLeft: 3, deadline: backlog.deadline, done: new Set(), attempts: {} });
const results = [];
const check = (name, fn) => { let ok = false, got; try { got = fn(); ok = got === true; } catch (e) { got = e.message; } results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  → " + got}`); };
const base = { id: "x", player_impact: 3, blocks_loop: false, effort: 3, risk: 2, deps: [] };

check("1. returns a finite number for every task in backlog.json", () => backlog.tasks.every((t) => Number.isFinite(priority_score(t, ctx()))) || "a task did not get a finite number");
check("2. same input, same output", () => backlog.tasks.every((t) => priority_score(t, ctx()) === priority_score(t, ctx())) || "two calls disagreed");
check("3. all else equal, blocking the loop scores higher", () => priority_score({ ...base, blocks_loop: true }, ctx()) > priority_score(base, ctx()) || "blocks_loop did not raise the score");
check("4. all else equal, less effort never scores lower", () => priority_score({ ...base, effort: 1 }, ctx()) >= priority_score({ ...base, effort: 5 }, ctx()) || "effort 1 scored below effort 5");

console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
if (results.every(Boolean)) { console.log("\nYour ranking of the real backlog:"); for (const t of [...backlog.tasks].sort((a, b) => priority_score(b, ctx()) - priority_score(a, ctx()))) console.log(`  ${priority_score(t, ctx()).toFixed(2).padStart(8)}  ${t.id}`); }
process.exit(results.every(Boolean) ? 0 : 1);
