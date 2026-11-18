// game.mjs — reads the rules' ground truth straight from the game checkout. Nothing here is invented:
// names, dates, voices and wiring all come from files the game itself loads.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const read = (root, rel) => readFileSync(join(root, rel), "utf8");
const sha = (text) => createHash("sha256").update(text).digest("hex");

export const SOURCES = [
  "source/data/story_studio_scenes.json",
  "source/data/story_timeline.player.json",
  "source/data/founder_origins_v1.json",
  "source/data/timeline.json",
  "source/data/platform_catalogue_v1.json",
  "source/data/freelance_briefs_v1.json",
];

// Real names the game never prints. Most come from the timeline's own event ids (each id is the real event);
// the short list covers the real companies behind the stand-ins.
const REAL_COMPANIES = ["Atari", "Apple", "IBM", "Magnavox", "Nintendo", "Sega", "Konami", "Taito", "Midway", "MITS", "Altair", "Bushnell", "Nutting", "Computer Space", "Odyssey", "Pong", "Spacewar"];

export function loadGame(root) {
  const files = Object.fromEntries(SOURCES.map((rel) => [rel, read(root, rel)]));
  const scenes = JSON.parse(files[SOURCES[0]]);
  const news = JSON.parse(files[SOURCES[1]]).events;
  const founder = JSON.parse(files[SOURCES[2]]).profiles.founder_01;
  const timeline = JSON.parse(files[SOURCES[3]]);
  const platforms = JSON.parse(files[SOURCES[4]]);
  const briefs = JSON.parse(files[SOURCES[5]]).briefs;

  // Stand-in names and the first date each may appear: brand names from brand_ids, and capitalised names in headlines/bodies.
  const firstSeen = new Map();
  const note = (name, date) => { if (!firstSeen.has(name) || date < firstSeen.get(name)) firstSeen.set(name, date); };
  const allowedAlways = new Set(["The Circuit Courier", "Circuit Courier", "Juniper Circuit", "Lantern Venue Cooperative", "International Circuit Works"]);
  for (const e of news) {
    const date = e.schedule.date;
    for (const b of e.brand_ids || []) note(b.replace(/^brand_/, "").split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "), date);
    for (const m of `${e.headline}\n${e.body}`.matchAll(/\b([A-Z][a-z]+(?: [A-Z][a-z]+)+)\b/g)) if (!allowedAlways.has(m[1])) note(m[1], date);
  }
  const realNames = new Set(REAL_COMPANIES);
  for (const e of news) realNames.add(e.id.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "));
  for (const n of [...realNames]) if (n.length < 4 || /^(Cave|Tank|Breakout|Gun Fight|Speed Race|Space Race)$/.test(n)) realNames.delete(n); // ids that are ordinary words or that the stand-in reuses

  const platformDate = platforms.products.filter((p) => p.kind === "target").map((p) => p.access_on_by_region?.NA).filter(Boolean).sort()[0];
  return {
    scenes, news, founder, timeline, briefs, firstSeen, realNames: [...realNames], platformDate,
    openingDate: timeline.default_start_date,
    sources: SOURCES.map((rel) => ({ path: rel, sha256: sha(files[rel]) })),
  };
}

// The parts of a scene the loop may write. Everything else is wiring and is locked.
export function editable(scene) {
  return { headline: scene.headline, body: scene.body, choices: scene.choices.map((c) => ({ id: c.id, label: c.label, tradeoff: c.tradeoff, outcome_copy: c.outcome_copy })) };
}
export function apply(scene, edit) {
  const out = structuredClone(scene);
  out.headline = edit.headline; out.body = edit.body;
  for (const c of out.choices) {
    const e = (edit.choices || []).find((x) => x.id === c.id) || {};
    for (const k of ["label", "tradeoff", "outcome_copy"]) if (typeof e[k] === "string") c[k] = e[k];
  }
  return out;
}

// What the player has lived through by this scene's date, stated from game data.
/// When the letter arrives, in words the writer can use. The trigger's internal name is kept out of the brief: the
/// first live run read "first_week_settled" as "the first week" and marked every honest letter down for it.
export function arrival(scene) {
  const t = scene.trigger;
  const when = {
    campaign_day: `It arrives on ${t.not_before}, a fixed day.`,
    first_week_settled: `It arrives on or after ${t.not_before}, once the studio's first settled accounts exist. The studio has been open since 1 November by then, so this is not its first week; do not call it one.`,
    first_actual_release: `It arrives on the day the player's first game is actually released, whenever that is: the date, the game's name and how long it took are not known when the letter is written, so it must not name or assume them. By then the founder has done months of paid jobs, bought a platform and made a game in the garage.`,
  }[t.type] || `It arrives on or after ${t.not_before}.`;
  return `When this letter arrives: ${when}`;
}

export function moment(game, scene) {
  const date = scene.trigger.not_before;
  const jobs = game.briefs.filter((b) => b.introduced_on <= date).map((b) => `${b.title} (from ${b.introduced_on})`);
  const lines = [
    `The studio opened on ${game.openingDate} in uncle ${game.founder.supporter.name.split(" ")[0]}'s garage. The founder is Alex Rivera; his strength is ${game.founder.strength.label}. His opening, as the game shows it: "${game.founder.opening.body.replace(/\{cash\}/g, "his savings")}"`,
    `No game platform could be bought until ${game.platformDate}, so until then the founder earned money with paid jobs. Jobs open on or before ${date}: ${jobs.join("; ")}.`,
    `Studio bills are paid every day; paid jobs roughly cover them. A first game needs its setup charge plus the bills while it is made.`,
    arrival(scene),
  ];
  return lines.join("\n");
}
