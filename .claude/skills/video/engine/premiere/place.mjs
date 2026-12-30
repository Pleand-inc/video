#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { command, nfc, round, Stop } from "../base.mjs";
import { FRAME, one, text } from "../project.mjs";
import { Reader } from "../record/cut.mjs";
import { caption, TEMPLATE } from "./caption.mjs";
import { enter } from "./door.mjs";

const USAGE = `Lay cuts, sounds and captions into sequences of a project that the harness made, save it, and compare the saved file with the plan.

usage: place.mjs <project> <plan.json> [<plan.json> ...] [--again]

Each plan fills one sequence:

{ "sequence": "02.생선_2",
  "cuts": [{ "file": "1.원본/IMG_2934.MOV", "from": 192, "length": 84, "at": 0, "track": 1, "sound": 3, "mute": true, "scale": 50, "turn": 0, "off": false }],
  "sounds": [{ "file": "/library/pop.mp3", "from": 0, "length": 40, "at": 72, "track": 2 }],
  "captions": [{ "text": "생선 냄새 걱정된다면", "template": "bold.mogrt", "at": 0, "length": 84, "track": 3 }] }

All times are frames at 59.94 per second: from in the file, at in the sequence. Tracks count from 1; sound is the audio track of the cut's own sound and is that of
the picture when left out. off disables the picture and mute the sound of a cut. mute, scale, turn and off may be left out. A file is named from the work folder or in full, and must be in the project's bins already.
A template is a caption file exported from Premiere with one Korean text; its look stays. Left out, it is caption.mogrt beside this tool, in the team's usual style.

The tracks that a plan names must be empty or hold what the plan says; "replace": true clears them first. Other tracks are left alone.
What the saved file shows wrong or missing is laid again, up to three times. Several of these may run at once, for one project or for several.
--again is for a sequence that was handed over, and only when no person has edited it since.`;

const TRIES = 4;
const ticks = frames => String(frames * FRAME);
const same = (a, b) => nfc(a) === nfc(b);
const plain = t => nfc(t).replace(/\s+/g, " ").trim();

function read(file, folder) {
  let plan;
  try { plan = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { throw new Stop(`cannot read the plan ${file}: ${e.message}`); }
  const { sequence, cuts = [], sounds = [], captions = [], replace = false } = plan, faults = [], tried = new Set();
  const whole = (row, what, key, least) => { if (!Number.isInteger(row[key]) || row[key] < least) faults.push(`${what}: ${key} is ${row[key]}`); };
  const media = (row, what) => { row.file = path.resolve(folder, row.file ?? ""); if (!fs.existsSync(row.file)) faults.push(`${what}: no file ${row.file}`); };
  if (!sequence) faults.push("no sequence is named");
  cuts.forEach((c, i) => { Object.assign(c, { sound: c.sound ?? c.track, scale: c.scale ?? 100, turn: c.turn ?? 0, off: c.off ?? false, mute: c.mute ?? false }); media(c, `cut ${i + 1}`); whole(c, `cut ${i + 1}`, "sound", 1); });
  sounds.forEach((s, i) => media(s, `sound ${i + 1}`));
  captions.forEach((c, i) => {
    c.template = c.template ? path.resolve(path.dirname(file), c.template) : TEMPLATE;
    if (!plain(c.text ?? "")) faults.push(`caption ${i + 1}: no text`);
    if (!fs.existsSync(c.template) || !c.template.endsWith(".mogrt")) faults.push(`caption ${i + 1}: no template ${c.template}`);
    else if (!tried.has(c.template)) {   // before Premiere is touched
      tried.add(c.template);
      try { caption(fs.readFileSync(c.template), "가", 60); } catch (e) { faults.push(`caption ${i + 1}: ${path.basename(c.template)}: ${e.message}`); }
    }
  });
  for (const [what, rows] of [["cut", cuts], ["sound", sounds], ["caption", captions]]) rows.forEach((r, i) => {
    for (const [key, least] of [["at", 0], ["length", 1], ["track", 1], ...what === "caption" ? [] : [["from", 0]]]) whole(r, `${what} ${i + 1}`, key, least);
  });
  refuse(file, faults);
  return { file, sequence, cuts, sounds, captions, replace };
}

function refuse(file, faults) { if (faults.length) throw new Stop([`${file} was not laid: ${faults.length} faults`, ...faults.map(f => `  ${f}`)].join("\n")); }

// Compares the plan with what the files hold: a film without sound takes no audio track, and a still picture has no place to start from.
function fit(plan, media) {
  const faults = [], overlap = (what, rows) => {
    for (const track of new Set(rows.map(r => r.track))) rows.filter(r => r.track === track).sort((a, b) => a.at - b.at)
      .forEach((r, i, on) => { if (i && r.at < on[i - 1].at + on[i - 1].length) faults.push(`${what}${track}: two clips at frame ${r.at}`); });
  };
  for (const [what, rows] of [["cut", plan.cuts], ["sound", plan.sounds]]) rows.forEach((r, i) => {
    const m = r.holds = media.get(nfc(r.file));
    if (!m) return faults.push(`${what} ${i + 1}: not in the bins of the project: ${r.file}`);
    if (!(what === "cut" ? m.picture : m.sound)) faults.push(`${what} ${i + 1}: ${path.basename(r.file)} has no ${what === "cut" ? "picture" : "sound"}`);
    if (!m.still && r.from + r.length > Math.ceil(m.length / FRAME)) faults.push(`${what} ${i + 1}: ${path.basename(r.file)} ends at frame ${Math.floor(m.length / FRAME)}, the plan takes ${r.from} to ${r.from + r.length}`);
    if (what === "cut" && !m.sound) r.sound = null;
    if (m.still) r.from = 0;
  });
  overlap("V", [...plan.cuts, ...plan.captions]);
  overlap("A", [...plan.cuts.filter(c => c.sound).map(c => ({ ...c, track: c.sound })), ...plan.sounds]);
  refuse(plan.file, faults);
}

// What is on the tracks that the plan names, and what of the plan is not there as it should be.
function differences(reader, plan) {
  const { p } = reader, sequence = reader.sequences.get(nfc(plan.sequence));
  if (!sequence) throw new Stop(`no sequence ${plan.sequence} in the project. It has: ${[...reader.sequences.keys()].join(", ")}`);
  const looks = p.looks(sequence), rows = {};
  for (const kind of ["Video", "Audio"]) rows[kind] = [...p.items(sequence, kind)].map(([track, item]) => {
    const clip = p.ref(one(p.ref(one(item, "ClipTrackItem/SubClip")), "Clip"));
    return { ...p.row(track, item), kind, from: round(Number(text(clip, ".//InPoint") || 0) / FRAME), off: text(item, ".//IsMuted") === "true",
      raw: text(item, "ClipTrackItem/TrackItem/Start") || "0", says: kind === "Video" ? reader.titles(item).map(t => t.text) : [] };
  });
  const right = new Set(), on = (kind, track, r) => rows[kind].find(x => x.track === track && x.start === r.at && x.end === r.at + r.length);
  // A film with another frame rate starts on one of its own frames, so up to one of those away.
  const media = (x, r) => x && same(x.file, r.file) && (r.holds.still || Math.abs(x.from - r.from) <= (r.holds.picture ? Math.max(1, Math.ceil(r.holds.frame / FRAME)) : 1)), look = (x, c) => { const l = looks.get(`${x.track} ${x.start}`); return x.off === c.off && Math.abs(l.scale - c.scale) < .01 && Math.abs(l.turn - c.turn) < .01; };
  const cuts = plan.cuts.filter(c => { const v = on("Video", c.track, c), a = c.sound && on("Audio", c.sound, c); if (!media(v, c) || !look(v, c) || c.sound && !(media(a, c) && a.off === c.mute)) return true; right.add(v).add(a); return false; });
  const sounds = plan.sounds.filter(s => { const a = on("Audio", s.track, s); if (!media(a, s)) return true; right.add(a); return false; });
  const captions = plan.captions.filter(c => { const v = on("Video", c.track, c); if (!v?.says.includes(plain(c.text))) return true; right.add(v); return false; });
  const named = { Video: new Set([...plan.cuts, ...plan.captions].map(r => r.track)), Audio: new Set([...plan.cuts.map(c => c.sound), ...plan.sounds.map(s => s.track)]) };
  const extra = [...rows.Video, ...rows.Audio].filter(x => named[x.kind].has(x.track) && !right.has(x));
  return { cuts, sounds, captions, extra, count: cuts.length + sounds.length + captions.length + extra.length };
}

const describe = ({ cuts, sounds, captions, extra }) => [
  ...cuts.map(c => `V${c.track} frame ${c.at}: ${path.basename(c.file)} from ${c.from}`), ...sounds.map(s => `A${s.track} frame ${s.at}: ${path.basename(s.file)}`),
  ...captions.map(c => `V${c.track} frame ${c.at}: "${c.text}"`), ...extra.map(x => `${x.kind[0]}${x.track} frames ${x.start}-${x.end}: ${x.says[0] ?? path.basename(x.file)}, not in the plan`)];

export async function place(project, files, { again = false } = {}) {
  project = path.resolve(project);
  if (/\/Library\/CloudStorage\//.test(project)) throw new Stop("the project is in the shared Drive, which is read only for the harness");
  if (!fs.existsSync(project)) throw new Stop(`no project ${project}`);
  const folder = path.dirname(path.dirname(project)), plans = files.map(f => read(path.resolve(f), folder)), handed = path.join(path.dirname(project), "handoff.json");
  if (!again && fs.existsSync(handed)) {
    const before = Object.keys(JSON.parse(fs.readFileSync(handed, "utf8"))), taken = plans.find(p => before.some(s => same(s, p.sequence)));
    if (taken) throw new Stop(`${taken.sequence} was handed over, and a person may have worked on it. Use --again only when nobody has`);
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "captions-")), templates = new Map(), done = [];
  const door = await enter();
  try {
    const save = async () => { await door.order("save", { project }); return new Reader(project); };
    await door.order("open", { project });
    const ids = new Map((await door.order("items", { project })).items.map(([id, file]) => [nfc(file), id]));
    let reader = await save();
    const held = new Map([...reader.p.media()].filter(([file]) => ids.has(file)));
    for (const plan of plans) fit(plan, held);
    for (const [n, plan] of plans.entries()) {
      let left = differences(reader, plan), laid = 0;
      if (left.extra.length && !plan.replace && !again) throw new Stop([`${plan.sequence} holds clips on the tracks of the plan that the plan does not name. "replace": true clears them:`, ...describe({ cuts: [], sounds: [], captions: [], extra: left.extra }).slice(0, 12).map(l => `  ${l}`)].join("\n"));
      // Laid a little short and then drawn to its end: a clip that comes out a frame long would cut into the one behind it.
      const media = r => ({ id: ids.get(nfc(r.file)), from: ticks(r.from), to: ticks(r.from + (r.length > 8 ? r.length - 4 : r.length)), at: ticks(r.at), end: ticks(r.at + r.length), track: r.track - 1 }), first = left.count;
      for (let t = 0; t < TRIES && left.count; t++) {
        const values = { project, sequence: plan.sequence, remove: left.extra.map(x => ({ kind: x.kind.toLowerCase(), track: x.track - 1, at: x.raw })),
          cuts: left.cuts.toSorted((a, b) => a.at - b.at).map(c => ({ ...media(c), sound: c.sound ? c.sound - 1 : 0, scale: c.scale, turn: c.turn, off: c.off, mute: c.mute })), sounds: left.sounds.map(media),
          captions: left.captions.map((c, i) => {
            if (!templates.has(c.template)) templates.set(c.template, fs.readFileSync(c.template));
            const file = path.join(temp, `${n}-${t}-${i}.mogrt`);
            fs.writeFileSync(file, caption(templates.get(c.template), c.text, c.length));
            return { path: file, at: ticks(c.at), track: c.track - 1 };
          }) };
        if (t) laid += left.count;
        // An order that failed may have done a part of its work, so the file decides in either case.
        const failed = await door.order("build", values).then(() => null, e => e);
        if (failed && /not open|no such sequence|no track|gone from/.test(failed.message)) throw new Stop(`${plan.sequence}: ${failed.message}`);
        reader = await save();
        left = differences(reader, plan);
        if (failed && t === TRIES - 1) throw failed;
      }
      if (left.count) throw new Stop([`${plan.sequence}: ${left.count} things are still not as planned after ${TRIES} tries`, ...describe(left).slice(0, 20).map(l => `  ${l}`)].join("\n"));
      done.push({ sequence: plan.sequence, cuts: plan.cuts.length, sounds: plan.sounds.length, captions: plan.captions.length, laid: first, again: laid });
    }
  } finally { door.close(); fs.rmSync(temp, { recursive: true, force: true }); }
  return done;
}

await command(import.meta, async args => {
  const [project, ...files] = args.filter(a => a !== "--again");
  if (!files.length || files.some(f => f.startsWith("--"))) throw new Stop(USAGE);
  for (const d of await place(project, files, { again: args.includes("--again") }))
    console.log(`${d.sequence} holds ${d.cuts} cuts, ${d.sounds} sounds and ${d.captions} captions; the saved file agrees with the plan (${d.laid} laid now${d.again ? `, ${d.again} of them again` : ""})`);
});
