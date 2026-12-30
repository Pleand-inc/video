#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { command, nfc, Stop } from "../base.mjs";
import { FRAME, Project, TICKS } from "../project.mjs";

const USAGE = `Read a saved Premiere project and compare it with the editor's setup and with setup.json.

usage: check.mjs <work folder>       exit 0 when everything matches

It reads the file and not Premiere, so a tool that only claimed success is found out.`;

const FOLDERS = ["1.원본", "2.프로젝트", "3.자료", "4.나레이션", "5.썸네일", "6.완성본",
  "5.썸네일/1.원본", "5.썸네일/2.프로젝트", "5.썸네일/3.롱폼", "5.썸네일/4.숏폼", "6.완성본/1.롱폼", "6.완성본/2.숏폼"];
const BINS = ["원본", "프로젝트", "자료", "효과음", "BGM", "NEST", "기타"];
const show = JSON.stringify, sorted = rows => rows.toSorted();
const equal = (a, b) => show(a) === show(b);
const by = (...keys) => (a, b) => { for (const k of keys) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1; return 0; };

export function check(folder) {
  const faults = [], say = (ok, text) => { if (!ok) faults.push(text); }, home = path.join(folder, "2.프로젝트"), noted = path.join(home, "setup.json");
  if (!fs.existsSync(noted)) return [`no setup.json in ${home}: the path is wrong, setup has not finished there, or a person made the project`];
  const inside = fs.readdirSync(folder, { recursive: true, withFileTypes: true }), relative = e => nfc(path.relative(folder, path.join(e.parentPath, e.name)));
  const there = new Set(inside.filter(e => e.isDirectory()).map(relative)), absent = FOLDERS.filter(f => !there.has(f));
  say(!absent.length, `folders missing: ${absent.join(", ")}`);
  const plan = JSON.parse(fs.readFileSync(noted, "utf8")), old = ["title", "topics", "clips", "materials", "others", "skipped"].filter(k => !(k in plan));
  if (old.length) return [`setup.json lacks ${old.join(", ")}: an earlier version of setup made this project, so it cannot be checked by the present rules`];
  const full = file => nfc(path.join(path.resolve(folder), file)), name = nfc(path.basename(path.resolve(folder))).replace(/^\d{2,4}\.\d{1,2}\.\d{1,2}[_ ]*/, "");
  const projects = fs.readdirSync(home).filter(n => n.endsWith(".prproj")), file = projects.find(n => nfc(n) === `${name}_1.prproj`);
  if (!file) return [`no project ${name}_1.prproj, found ${projects.join(", ") || "none"}`];
  say(projects.length === 1, `other projects beside it: ${projects.join(", ")}`);
  const p = new Project(path.join(home, file)), { bins, items } = p.tree(), found = p.sequences();

  const top = bins.filter(b => b.length === 1).map(b => b[0]), loose = items.filter(i => !i.bin.length).map(i => i.name);
  // Another panel of the editors may have put an empty bin of its own beside them.
  const wrong = BINS.filter(b => top.filter(t => t === b).length !== 1), foreign = top.filter(t => !BINS.includes(t) && items.some(i => i.bin[0] === t));
  say(!wrong.length && !foreign.length, `bins at the top: ${top.join(", ")}`);
  say(!loose.length, `items outside every bin: ${loose.join(", ")}`);

  const title = nfc(plan.title), speech = `02.${title}_1`, topics = plan.topics.map(nfc);
  const fixed = ["01.원본", speech, "03.버리는컷", "04.인서트", "05.인트로", "06.자료", "07.쇼츠폼", ...topics.length ? topics : [`02.${title}_2`]];
  const listed = sorted(items.filter(i => equal(i.bin, ["프로젝트"])).map(i => i.name));
  say(equal(listed, sorted(fixed)), `in the bin 프로젝트: ${listed.join(", ")}`);
  for (const n of fixed) {
    if (!found.has(n)) { faults.push(`no sequence ${n}`); continue; }
    const { size, frame } = p.picture(found.get(n));
    say(size === "0,0,1080,1920" && frame === FRAME, `${n}: picture ${size}, ${(TICKS / frame).toFixed(3)} frames per second`);
    say(p.toneMapped(found.get(n)), `${n}: automatic tone mapping is off, so HDR clips turn white`);
  }

  const guides = found.has("07.쇼츠폼") ? p.clips(found.get("07.쇼츠폼"), "Video").map(g => [g.track, g.start, g.name]) : [];
  say(equal(guides, [[1, 0, "instagram"], [1, 1798, "tiktok"], [1, 5394, "youtube"]]), `07.쇼츠폼 holds ${show(guides)}`);

  // Footage lies in the bin that has the name of its folder.
  const bin = f => ["원본", ...path.relative(full("1.원본"), f).split(path.sep).slice(0, -1)].join("/");
  const wanted = [...plan.clips.map(c => full(c.file)).map(f => `${f} in ${bin(f)}`), ...plan.materials.map(m => `${full(m)} in 자료`), ...plan.others.map(o => `${full(o.file)} in ${nfc(o.bin)}`)].sort();
  const present = items.filter(i => ["원본", "자료", "기타"].includes(i.bin[0])).map(i => `${i.file ?? i.name} in ${i.bin.join("/")}`).sort();
  const apart = [...wanted.filter(w => !present.includes(w)), ...present.filter(w => !wanted.includes(w))];
  say(equal(present, wanted), `files in the bins 원본, 자료 and 기타 differ: ${apart.join(", ") || "one is there twice"}`);
  const known = new Set([...plan.clips, ...plan.others, ...plan.skipped].map(c => full(c.file)).concat(plan.materials.map(full)));
  for (const e of inside) {
    const place = relative(e);
    if (e.isFile() && /^(1\.원본|3\.자료|4\.나레이션)\//.test(place) && !place.split("/").some(n => n.startsWith("."))) say(known.has(full(place)), `added after setup and not in the project: ${place}`);
  }

  const clips = plan.clips.map(c => ({ track: c.track, start: c.start, end: c.start + c.frames, file: full(c.file), scale: c.scale, turn: c.turn ?? 0 })).sort(by("track", "start", "end", "file"));
  for (const n of ["01.원본", speech].filter(s => found.has(s))) {
    const looks = p.looks(found.get(n));
    for (const c of clips) {
      const l = looks.get(`${c.track} ${c.start}`);
      say(l && Math.abs(l.scale - c.scale) <= .01 && Math.abs(l.turn - c.turn) <= .01, `${n}: V${c.track} frame ${c.start} has the look ${show(l)} instead of scale ${c.scale}, turn ${c.turn}`);
    }
    for (const kind of ["Video", "Audio"]) {
      const got = p.clips(found.get(n), kind);
      say(got.length === clips.length, `${n}: ${got.length} ${kind.toLowerCase()} clips instead of ${clips.length}`);
      // The end may differ by a frame, since the length of a file is rarely a whole number of frames.
      clips.forEach((w, i) => { const g = got[i]; if (g) say(w.track === g.track && w.start === g.start && Math.abs(w.end - g.end) <= 1 && w.file === g.file, `${n}: ${kind.toLowerCase()} clip ${show(g)} instead of ${show(w)}`); });
    }
  }
  return faults;
}

await command(import.meta, args => {
  if (args.length !== 1) throw new Stop(USAGE);
  const faults = check(args[0]);
  console.log(faults.length ? [`${faults.length} faults`, ...faults.map(f => `  ${f}`)].join("\n") : "the setup matches");
  return faults.length ? 1 : 0;
});
