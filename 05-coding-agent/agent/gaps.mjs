// gaps.mjs — gap detection. A task is "open" while any of its checks fails against the real project.
// Checks are facts a stranger could re-run; the agent never marks its own work done.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

export function runCheck(root, check) {
  const file = check.path ? join(root, check.path) : null;
  const text = () => (existsSync(file) ? readFileSync(file, "utf8") : null);
  switch (check.type) {
    case "file_exists":
      return { ok: existsSync(file), detail: existsSync(file) ? "" : `${check.path} does not exist` };
    case "file_contains": {
      const t = text(); const ok = t != null && new RegExp(check.pattern).test(t);
      return { ok, detail: ok ? "" : `${check.path} has nothing matching /${check.pattern}/` };
    }
    case "file_not_contains": {
      const t = text(); const ok = t != null && !new RegExp(check.pattern).test(t);
      return { ok, detail: ok ? "" : t == null ? `${check.path} does not exist` : `${check.path} still matches /${check.pattern}/` };
    }
    case "command": {
      const r = spawnSync(check.cmd, { cwd: root, shell: true, encoding: "utf8", timeout: (check.timeout_s || 420) * 1000 });
      const out = ((r.stdout || "") + (r.stderr || "")).slice(-4000);
      const ok = r.status === 0;
      return { ok, detail: ok ? "" : `\`${check.cmd}\` exited ${r.status ?? "timeout"}\n${out}` };
    }
    default:
      return { ok: false, detail: `unknown check type "${check.type}"` };
  }
}

// → [{ check, ok, detail }] for one task. opts.skipCommands lets --plan stay fast and offline.
export function detectGaps(root, task, opts = {}) {
  return (task.checks || []).filter((c) => !(opts.skipCommands && c.type === "command")).map((check) => ({ check, ...runCheck(root, check) }));
}
export const openGaps = (results) => results.filter((r) => !r.ok);
