// coder.mjs — the code-writing step. A coder is any async function:
//   coder({ task, files, feedback, attempt }) → { edits: [{ path, find, replace }], files: [{ path, content }], notes }
// `edits` change existing files by exact, unique text; `files` create new ones. The loop, not the coder, enforces the allowlist and runs the checks.
// The live coder calls the Anthropic Messages API. The key comes from the environment (ANTHROPIC_API_KEY);
// it is never written to a file or a log.

export function buildPrompt({ task, files, feedback, attempt }) {
  const parts = [
    "You are the code-writing step of a goal-oriented coding agent working on Evolution of Gaming, a Godot 4.5.2 (GDScript) studio-management game.",
    `TASK ${task.id}: ${task.title}`,
    `WHY: ${task.why}`,
    task.brief ? `BRIEF:\n${task.brief}` : "",
    "You may create or replace ONLY these paths (globs): " + task.allowlist.join(", "),
    "The task is finished when every one of these checks passes:\n" + task.checks.map((c) => "- " + JSON.stringify(c)).join("\n"),
    "Current contents of the files you may need:\n" + files.map((f) => `=== ${f.path} ===\n${f.content ?? "(file does not exist yet)"}`).join("\n\n"),
    feedback ? `Attempt ${attempt - 1} did not pass. What failed:\n${feedback}\nFix the cause; do not weaken a check.` : "",
    'Reply with ONE JSON object and nothing else, in this shape:\n{"edits":[{"path":"...","find":"exact text that appears ONCE in the current file","replace":"what to put there instead"}],"files":[{"path":"...","content":"complete contents of a NEW file"}],"notes":"one or two sentences on what you changed and why"}\nUse "edits" for files that already exist (keep each find short but unique; copy it character for character, tabs included). Use "files" only for files that do not exist yet. Either list may be empty.',
  ];
  return parts.filter(Boolean).join("\n\n");
}

export function parseReply(text) {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("coder reply had no JSON object");
  const obj = JSON.parse(text.slice(start, end + 1));
  obj.files = obj.files || []; obj.edits = obj.edits || [];
  if (!Array.isArray(obj.files) || !Array.isArray(obj.edits)) throw new Error('"files" and "edits" must be arrays');
  if (!obj.files.length && !obj.edits.length) throw new Error("coder reply changed nothing");
  for (const f of obj.files) if (typeof f.path !== "string" || typeof f.content !== "string") throw new Error("each file needs a string path and string content");
  for (const e of obj.edits) if (typeof e.path !== "string" || typeof e.find !== "string" || typeof e.replace !== "string" || !e.find) throw new Error("each edit needs a string path, find and replace");
  return { files: obj.files, edits: obj.edits, notes: String(obj.notes || "") };
}

export function anthropicCoder({ model = process.env.EOG_AGENT_MODEL || "claude-sonnet-5-5", maxTokens = 16000 } = {}) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set in this shell");
  return async (input) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "user", content: buildPrompt(input) }] }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    return { ...parseReply(body.content.map((c) => c.text || "").join("")), model, usage: body.usage };
  };
}
