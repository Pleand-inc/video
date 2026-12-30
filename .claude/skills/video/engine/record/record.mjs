#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { command, nfc, round, Stop, throughProxy } from "../base.mjs";
import { mayFetch } from "../drive.mjs";
import { ROOT } from "../tools.mjs";
import { compare, Reader, say } from "./cut.mjs";
import { database, remove, settle, sync, write } from "./store.mjs";

const USAGE = `Keep the records of the videos: what Claude handed over, what a person made of it, and which corrections come back.

usage: record.mjs handoff <project> <category> <sequence> [--again] [--trial "<text>"]
                                                                     save the first cut as it is now, before a person edits it
       record.mjs finish <video> <project> <sequence>                compare the final cut with it and write the result into the record
       record.mjs results <video> <key>=<value> ...                  add what the video earned after it went out, such as views=12000 days=7
       record.mjs pending                                            videos handed over and not yet recorded as finished
       record.mjs points [<category>]                                corrections that no retrospective has settled, most frequent first
       record.mjs trials [<category>]                                what each video tried and what it earned
       record.mjs retrospective                                      start the file of a retrospective from the finished records
       record.mjs sync                                               send and fetch now, and say what differed. auto.mjs does the same unasked
       record.mjs remove <video>                                     delete the record of a video and its handoff, for the whole team. Takes a file too,
                                                                     such as retrospectives/2027-01-04.md. The database keeps the last text
       record.mjs settle <file>                                      after a record was changed on two Macs: the text here now holds both

--trial is the one thing this video tries that the team has not proven, in a sentence. With --again the old one stays unless a new one is given.

The records lie in experience/ of the repository and in the team's database. Every command syncs them first, and those that write do so afterwards too.
--records <folder> takes another folder and leaves the database alone.
A category is the name of a file in knowledge/styles, such as recipe or meta-ad.`;

const OFTEN = 3;    // videos. Two can be chance or one shoot. A first guess, to be judged at the first retrospective
const CATEGORIES = fs.readdirSync(path.join(import.meta.dirname, "../../knowledge/styles")).filter(n => n.endsWith(".md") && n !== "common.md").map(n => n.slice(0, -3)).sort();
// A fault is wrong in any video, a taste is a person's choice, a result is backed by what a video earned.
const POINT = /^- `([a-z0-9-]+)`(?: \((fault|taste|result)\))?: (.+)$/gm;
const SETTLED = /^- `([a-z0-9-]+)` -> (?:added|changed|removed|left)\b/gm;
const today = () => new Date().toLocaleDateString("sv-SE");
const read = file => fs.readFileSync(file, "utf8");
const known = category => { if (category && !CATEGORIES.includes(category)) throw new Stop(`no category ${category}. There are: ${CATEGORIES.join(", ")}`); };
const list = (folder, end) => fs.existsSync(folder) ? fs.readdirSync(folder).filter(n => n.endsWith(end) && !n.startsWith(".")).sort() : [];
const recordOf = (root, name) => path.join(root, "videos", `${name}.md`);

// name -> { head, text } of every video.
function records(root) {
  const out = new Map(), folder = path.join(root, "videos");
  for (const n of list(folder, ".md")) {
    const text = read(path.join(folder, n)), head = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!head) throw new Stop(`${n} has no fields between --- lines at the top`);
    out.set(nfc(n.slice(0, -3)), { text, head: Object.fromEntries(head[1].split("\n").filter(l => l.includes(": ")).map(l => [l.slice(0, l.indexOf(": ")), l.slice(l.indexOf(": ") + 2)])) });
  }
  return out;
}

function record(root, name) {
  const all = records(root), found = all.get(nfc(name));
  if (!found) throw new Stop(`no record ${nfc(name)}. There are: ${[...all.keys()].join(", ") || "none"}`);
  return found;
}

// The record with some of its fields set.
function fields(text, values) {
  for (const [key, value] of Object.entries(values)) {
    const line = new RegExp(`^${key}:.*$`, "m");
    if (!line.test(text)) throw new Stop(`the record has no field ${key}`);
    text = text.replace(line, () => `${key}: ${value}`);
  }
  return text;
}

const section = (text, title) => (`${text}\n# `.match(new RegExp(`^# ${title}\\n([\\s\\S]*?)(?=^# )`, "m"))?.[1] ?? "").trim();

function cutOf(project, sequence) {
  const reader = new Reader(project), name = nfc(sequence);
  if (!reader.sequences.has(name)) throw new Stop(`no sequence ${name} in the project. It has: ${[...reader.sequences.keys()].join(", ")}`);
  return reader.cut(name);
}

function handoff(root, [project, category, sequence], { again, trial }) {
  known(category);
  const cut = cutOf(project, sequence);
  sequence = nfc(sequence);
  if (!cut.pictures.length) throw new Stop(`${sequence} is empty`);
  const beside = path.dirname(path.resolve(project)), job = nfc(path.basename(path.dirname(beside)));
  const day = job.match(/^\d{2,4}\.\d{1,2}\.\d{1,2}/)?.[0], title = sequence.replace(/^\d{2}\.\s*/, "").replace(/_\d+$/, ""), name = day ? `${day}_${title}` : title;
  const store = path.join(beside, "handoff.json"), file = recordOf(root, name), saved = fs.existsSync(store) ? JSON.parse(read(store)) : {}, old = fs.existsSync(file) ? read(file) : null;
  if ((sequence in saved || old !== null) && !again)
    throw new Stop(`${name} was handed over before. Use --again only when no person has edited the cut since, for it replaces what they are compared with`);
  if (old !== null && !old.includes("\nstate: handed-over\n")) throw new Stop(`${name} is finished. Its record stays as it is`);
  trial ??= old === null ? "" : section(old, "Trial");
  saved[sequence] = { date: today(), category, cut };
  write(store, JSON.stringify(saved, null, 1));
  // The same for the team, whose Macs do not have the job's folder.
  write(path.join(root, "handoffs", `${name}.json`), JSON.stringify({ [sequence]: saved[sequence] }, null, 1));
  write(file, `---\nvideo: ${name}\njob: ${job}\ncategory: ${category}\nstate: handed-over\nfirst_cut: ${sequence}\nhanded_over: ${today()}\nfinal_cut: \nfinished: \nkept: \n---\n\n`
    + `# Trial\n\n${trial.trim()}\n\n# What changed\n\n# Why\n\n# Points\n\n# Results\n`);
  console.log(`handed over: ${name}, ${round(cut.seconds, 1).toFixed(1)} s, ${cut.pictures.length} cuts, ${cut.captions.length} captions\n${store}\n${file}`);
}

// handoff.json lies beside the project. When the editor worked elsewhere, it is in the job on this Mac or among the records.
function firstCut(root, name, project, { job, first_cut }) {
  const places = [path.join(path.dirname(path.resolve(project)), "handoff.json"), path.join(path.dirname(path.resolve(root)), "jobs", job, "2.프로젝트", "handoff.json"),
    path.join(root, "handoffs", `${name}.json`)];
  for (const place of places) {
    const saved = fs.existsSync(place) && JSON.parse(read(place));
    if (saved && first_cut in saved) return saved[first_cut].cut;
  }
  throw new Stop(`no first cut ${first_cut} in: ${places.join(", ")}`);
}

function finish(root, [video, project, sequence]) {
  const name = nfc(video), { head, text } = record(root, name);
  if (head.state !== "handed-over") throw new Stop(`${name} is finished already`);
  const difference = compare(firstCut(root, name, project, head), cutOf(project, sequence));
  const lines = say(difference).split("\n").map(l => `${l.startsWith("  ") ? "  " : ""}- ${l.trim()}`).join("\n");
  const filled = fields(text, { state: "finished", final_cut: nfc(sequence), finished: today(), kept: round(difference.kept, 2).toFixed(2) });
  write(recordOf(root, name), filled.replace(/# What changed\n[\s\S]*?(?=\n# Why)/, () => `# What changed\n\n${lines}\n`));
  console.log(say(difference));
}

function results(root, [video, ...pairs]) {
  const name = nfc(video), { text } = record(root, name);
  if (!pairs.length || pairs.some(p => !/^[a-z0-9_]+=[\s\S]+$/.test(p))) throw new Stop("give the results as key=value, such as views=12000 hold_3s=0.42 days=7");
  const lines = text.trimEnd().split("\n"), line = `- ${today()}: ${pairs.map(nfc).join(", ")}`;
  if (!lines.includes("# Results")) lines.push("", "# Results");
  const at = lines.indexOf("# Results") + 1, next = lines.findIndex((l, i) => i >= at && l.startsWith("# ")), end = next < 0 ? lines.length : next; // the section ends at the next title
  const earlier = lines.slice(at, end).filter(l => l.trim());
  write(recordOf(root, name), [...lines.slice(0, at), "", ...earlier, line, ...end < lines.length ? ["", ...lines.slice(end)] : []].join("\n") + "\n");
  console.log(`${name}\n${line}`);
}

function trials(root, category) {
  known(category);
  const out = new Map();
  for (const [name, { head, text }] of records(root)) {
    if (category && head.category !== category) continue;
    const earned = section(text, "Results").split("\n").filter(l => l.startsWith("- ")).map(l => l.slice(2));
    out.set(name, [`- ${name} (${head.category}, ${head.state}${head.kept?.trim() ? `, kept ${head.kept}` : ""})`, `  - tried: ${section(text, "Trial") || "nothing named"}`,
      ...(earned.length ? earned : ["nothing yet"]).map(e => `  - earned ${e}`)].join("\n"));
  }
  return out;
}

function pending(root) {
  for (const [name, { head }] of records(root)) if (head.state === "handed-over") console.log(`${name}: ${head.category}, handed over on ${head.handed_over}, job ${head.job}`);
}

// point -> category -> [{ name, kind, words }], without the videos that settled it.
function openPoints(root) {
  const settled = new Map(), out = new Map(), folder = path.join(root, "retrospectives");
  for (const n of list(folder, ".md")) {
    const text = read(path.join(folder, n)), videos = [...text.matchAll(/^- read: (.+)$/gm)].map(m => m[1]);
    for (const [, point] of text.matchAll(SETTLED)) settled.set(point, new Set([...settled.get(point) ?? [], ...videos]));
  }
  for (const [name, { head, text }] of records(root)) {
    if (head.state !== "finished") continue;
    for (const [point, [kind, words]] of new Map([...text.matchAll(POINT)].map(([, p, k, w]) => [p, [k, w]]))) {
      if (settled.get(point)?.has(name)) continue;
      if (!out.has(point)) out.set(point, new Map());
      const by = out.get(point);
      by.set(head.category, [...by.get(head.category) ?? [], { name, kind: kind ?? "unsorted", words }]);
    }
  }
  return out;
}

function points(root, category) {
  known(category);
  const lines = [];
  for (const [point, by] of openPoints(root)) {
    if (category && !by.has(category)) continue;
    const rows = [...by.values()].flat(), [most, its] = [...by].reduce((a, b) => b[1].length > a[1].length ? b : a);
    const where = its.length >= OFTEN ? `often in ${most}` : rows.length >= OFTEN ? "often, across categories" : "seen";
    const text = `- \`${point}\`: ${where}, ${rows.length} videos (${[...by].sort().map(([c, v]) => `${c} ${v.length}`).join(", ")}), ${[...new Set(rows.map(r => r.kind))].sort().join(" and ")}\n`
      + rows.map(r => `  - ${r.name}: ${r.words}`).join("\n");
    lines.push([rows.length, text]);
  }
  return lines.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)).map(l => l[1]).join("\n");
}

function retrospective(root) {
  const done = [...records(root)].filter(([, { head }]) => head.state === "finished");
  if (!done.length) throw new Stop("no finished record yet, so there is nothing to look back on");
  const file = path.join(root, "retrospectives", `${today()}.md`), kept = new Map(), names = new Set(done.map(([name]) => name));
  if (fs.existsSync(file)) throw new Stop(`${file} exists already`);
  for (const [, { head }] of done.toSorted((a, b) => a[1].head.finished < b[1].head.finished ? -1 : a[1].head.finished > b[1].head.finished ? 1 : 0))
    kept.set(head.category, [...kept.get(head.category) ?? [], head.kept]);
  write(file, `# Retrospective of ${today()}\n\n## Records\n\n${[...names].map(n => `- read: ${n}`).join("\n")}`
    + `\n\n## Kept of the first cut, oldest first\n\n${[...kept].sort().map(([c, v]) => `- ${c}: ${v.join(", ")}`).join("\n")}`
    + `\n\n## Trials and what they earned\n\n${[...trials(root)].filter(([n]) => names.has(n)).map(([, block]) => block).join("\n")}`
    + `\n\n## Open points\n\n${points(root) || "none"}\n\n## Decisions of the user\n\n`);
  console.log(read(file) + file);
}

// Without the database the work goes on with the copy on this Mac, and the reader is told.
async function team(root, db, needed = false) {
  if (!db) { if (needed) throw new Stop("no key NEON_RECORDS_URL in .env; ask the team for it"); console.error("no key NEON_RECORDS_URL in .env: only the records on this Mac are used"); return null; }
  let done;
  try { done = await sync(root, db); } catch (e) {
    const text = `the team's records were not reached (${String(e.cause?.message ?? e.message).slice(0, 160)})`;
    if (needed) throw new Stop(text);
    console.error(`${text}: only those on this Mac are used for now. They are sent and fetched by themselves once the database answers`);
    return null;
  }
  for (const [what, files] of [["sent", done.sent], ["fetched", done.fetched], ["deleted by the team", done.removed]]) if (files.length) console.error(`${what}: ${files.join("; ")}`);
  for (const d of done.differ) console.error(`changed on two Macs: ${d}. The other text is in ${path.join(root, ".theirs")}: join both here, then run record.mjs settle, which sends it`);
  return done;
}

export async function main(args) {
  const given = name => { const i = args.indexOf(name); if (i < 0 || i === args.length - 1) return undefined; const [, value] = args.splice(i, 2); return value; };
  args = [...args];
  const other = given("--records"), trial = given("--trial"), again = args.includes("--again"), root = other ?? path.join(ROOT, "experience");
  const [what, ...rest] = args.filter(a => a !== "--again"), few = rest.length < 2;
  const run = {
    handoff: rest.length === 3 && (() => handoff(root, rest, { again, trial })),
    finish: rest.length === 3 && (() => finish(root, rest)),
    results: rest.length > 1 && (() => results(root, rest)),
    trials: few && (() => console.log([...trials(root, ...rest).values()].join("\n") || "no records")),
    pending: !rest.length && (() => pending(root)),
    points: few && (() => console.log(points(root, ...rest) || "no open points")),
    retrospective: !rest.length && (() => retrospective(root)),
    sync: !rest.length && !other && (() => {}),
    remove: rest.length === 1 && !other && (async () => {
      const name = nfc(rest[0]), files = name.includes("/") ? [name] : [`videos/${name}.md`, `handoffs/${name}.json`].filter(p => fs.existsSync(path.join(root, p)));
      if (!files.length) record(root, name);
      for (const file of files) { await remove(root, db, file); console.log(`deleted for the whole team: ${file}`); }
    }),
    settle: rest.length === 1 && !other && (() => settle(root, database(), rest[0])),
  }[what];
  if (!run) throw new Stop(USAGE);
  mayFetch(); // a project that Drive keeps online only: one small file and no footage
  const db = other ? null : database();
  const before = other ? null : await team(root, db, ["sync", "settle", "remove"].includes(what));
  if (what === "sync" && !before.sent.length && !before.fetched.length && !before.removed.length && !before.differ.length) console.log("the records here and those of the team are the same");
  await run();
  if (before && ["handoff", "finish", "results", "settle"].includes(what)) await team(root, db);
  return what === "sync" && before.differ.length ? 1 : 0;
}

await command(import.meta, args => (args.includes("--records") ? undefined : throughProxy()) ?? main(args));
