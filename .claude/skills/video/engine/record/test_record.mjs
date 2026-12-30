#!/usr/bin/env node
// Test the comparison, the records and their sync on small made projects with known changes. Needs no Premiere and no database.
//
// usage: test_record.mjs       exit 0 when every answer is right
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import zlib from "node:zlib";
import { Stop } from "../base.mjs";
import { TICKS } from "../project.mjs";
import { compare, Reader, say } from "./cut.mjs";
import { main } from "./record.mjs";
import { keep } from "./auto.mjs";
import { remove, settle, sync, unsent, write } from "./store.mjs";

const faults = [], read = file => fs.readFileSync(file, "utf8"), log = console.log;
const want = (name, found, wanted) => { if (!isDeepStrictEqual(found, wanted)) faults.push(`${name}: ${JSON.stringify(found)} instead of ${JSON.stringify(wanted)}`); };

// Writes the few elements of a Premiere project that the reader uses.
class Made {
  xml = []; n = 0; sequences = {};

  add(tag, inside, uid = false) { this.n++; this.xml.push(`<${tag} ${uid ? "ObjectUID" : "ObjectID"}="${this.n}">${inside}</${tag}>`); return this.n; }
  param(name, value) { return this.add("Param", `<Name>${name}</Name><StartKeyframe>-1,${value},0</StartKeyframe>`); }
  effect(name, params = [], layer = "") {
    return this.add("Effect", `<DisplayName>${name}</DisplayName><InstanceName>${layer}</InstanceName><Params>${params.map(p => `<Param ObjectRef="${p}"/>`).join("")}</Params>`);
  }

  // texts: the font, then what the caption held before, then what it says. shared: write only the hash of an equal text.
  caption(texts, layer, { y = .65, shared } = {}) {
    const parts = texts.flatMap(t => { const b = Buffer.from(t), n = Buffer.alloc(4); n.writeUInt32LE(b.length); return [n, b, Buffer.alloc(1)]; });
    const data = shared ? "" : Buffer.concat([Buffer.from("abcd"), ...parts, Buffer.from("0000")]).toString("base64");
    const source = this.add("Param", `<Name>Source Text</Name><StartKeyframeValue BinaryHash="${shared ?? this.n}">${data}</StartKeyframeValue>`);
    return this.effect("Text", [source, this.param("Position", `0.1:${y}`)], layer);
  }

  clip(at, to, file = "", start = 0, { speed = 1, off = false, effects = [], gain, nested, adjust = false } = {}) {
    const source = nested ? this.add("SequenceSource", `<Sequence ObjectURef="${this.sequences[nested]}"/>`)
      : this.add("MediaSource", `<Media ObjectURef="${this.add("Media", `<FilePath>${file}</FilePath>`, true)}"/>`);
    const inside = `<Source ObjectRef="${source}"/><InPoint>${Math.round(start * TICKS)}</InPoint><OutPoint>${Math.round((start + (to - at) * speed) * TICKS)}</OutPoint>`
      + (gain === undefined ? "" : `<Gain>${gain}</Gain>`) + (adjust ? "<AdjustmentLayer>true</AdjustmentLayer>" : "");
    const sub = this.add("SubClip", `<Clip ObjectRef="${this.add("Clip", inside)}"/><Name>x</Name>`), chain = this.add("Chain", effects.map(e => `<Component ObjectRef="${e}"/>`).join(""));
    return this.add("Item", `<ClipTrackItem><ComponentOwner><Components ObjectRef="${chain}"/></ComponentOwner><TrackItem><Start>${Math.round(at * TICKS)}</Start>`
      + `<End>${Math.round(to * TICKS)}</End></TrackItem><SubClip ObjectRef="${sub}"/><IsMuted>${off}</IsMuted></ClipTrackItem>`);
  }

  sequence(name, video, audio = []) {
    const groups = [["VideoTrackGroup", video], ["AudioTrackGroup", audio]].map(([tag, tracks]) => {
      const links = tracks.map(track => `<Track ObjectURef="${this.add("Track", `<ClipItems><TrackItems>${track.map(i => `<TrackItem ObjectRef="${i}"/>`).join("")}</TrackItems></ClipItems>`, true)}"/>`).join("");
      return `<TrackGroup><Second ObjectRef="${this.add(tag, `<Tracks>${links}</Tracks>`)}"/></TrackGroup>`;
    });
    this.sequences[name] = this.add("Sequence", `<Name>${name}</Name>${groups.join("")}`, true);
  }

  save(file) { fs.writeFileSync(file, zlib.gzipSync(`<PremiereData>${this.xml.join("")}</PremiereData>`)); }
}

const MAC = "/Users/a/26.01.02_[시험]국/1.원본/", WINDOWS = "C:\\영상편집\\26.01.02_[시험]국\\1.원본\\";

function first(file) {
  const m = new Made(), title = (at, to, text) => m.clip(at, to, "119", 0, { effects: [m.caption(["TDTDCloudGo", text], text)] });
  const v1 = [["A", 0, 10], ["B", 2, 5], ["C", 4, 0], ["D", 6, 20], ["E", 8, 30]].map(([n, at, start]) => m.clip(at, at + 2, `${MAC}${n}.MOV`, start));
  const v2 = [m.clip(4, 6, `${MAC}항공샷/C.MOV`, 7, { off: true })];
  const text = [title(0, 2, "국 끓이는 법"), title(2, 4, "물을 많이 넣어 주세요"), title(6, 8, "지워질 자막")];
  m.sequence("02.국_2", [v1, v2, text], [[m.clip(0, 10, "/lib/효과음/pop.mp3", 0, { gain: .1 })], [m.clip(0, 10, "/lib/브금/song.mp3", 0, { gain: .1 })]]);
  m.sequence("02.빈칸_2", [[m.clip(0, 2, `${MAC}A.MOV`), m.clip(5, 6, `${MAC}B.MOV`), m.clip(20, 30, `${MAC}C.MOV`)], [title(2, 5, "만들 장면")]]);
  m.save(file);
}

// E moved to the front, A shortened by half a second, B left out, C now from above, D faster in a nested sequence, F new.
function last(file) {
  const m = new Made();
  m.sequence("NEST", [[m.clip(0, 9, `${WINDOWS}D.MOV`, 18, { speed: 2 })]]);
  const v1 = [m.clip(0, 2, `${WINDOWS}E.mov`, 30), m.clip(2, 3.5, `${WINDOWS}A.mov`, 10), m.clip(3.5, 5.5, `${WINDOWS}C.mov`, 0), m.clip(5.5, 6.5, "", 1, { nested: "NEST" }),
    m.clip(6.5, 7.5, `${WINDOWS}F.mov`, 0), m.clip(7.5, 8.5, `${WINDOWS}F.mov`, 1), m.clip(30, 40, `${WINDOWS}B.mov`, 0)];
  const v2 = [m.clip(3.5, 5.5, `${WINDOWS}항공샷\\C.mov`, 7), m.clip(0, 8, "111", 0, { adjust: true, effects: [m.effect("Lumetri Color")] }), m.clip(0, 3, "C:\\x\\3.자료\\풍선.png")];
  const moved = m.effect("Motion", [m.param("Position", "0.5:0.4")]), old = m.caption(["TDTDCloudGo", "예전에 쓰던 아주 긴 자막 문구", "국 끓이는 법"], "Alright");
  const text = [m.clip(0, 2, "119", 0, { effects: [moved, old] }), m.clip(2, 3.5, "119", 0, { effects: [m.caption(["TDTDCloudGo", "물을 많이 넣어요"], "물을 많이 넣어요")] }),
    m.clip(5, 6, "119", 0, { effects: [m.caption(["TDTDCloudGo", " 파", "마지막에"], "마지막에 파")] }), m.clip(6.5, 7.5, "119", 0, { effects: [m.caption([], "Alright", { shared: old - 3 })] })];
  m.sequence("02.국_3", [v1, v2, text], [[m.clip(1, 2, "C:\\효과음\\pop.mp3", 0, { gain: .2 }), m.clip(3, 4, "C:\\효과음\\ding.mp3")], [m.clip(0, 9, "C:\\브금\\song.mp3", 0, { gain: .05 })]]);
  m.save(file);
}

async function run(...args) {
  const out = [];
  console.log = line => out.push(`${line}\n`);
  try { await main(args); } catch (e) { if (!(e instanceof Stop)) throw e; return `stopped: ${e.message}`; } finally { console.log = log; }
  return out.join("");
}

function comparison(a, b) {
  const d = compare(new Reader(a).cut("02.국_2"), new Reader(b).cut("02.국_3")), files = rows => rows.map(r => r.file);
  want("length", d.seconds, [10, 8.5]);
  want("number of cuts", d.cuts, [5, 5]);
  want("kept", d.kept, .55);  // A 1.5 s, D 2 s, E 2 s of 10 s; the main camera of C gave way to the one from above
  want("untouched", d.untouched, 0);
  want("removed", files(d.removed), ["1.원본/B.MOV", "1.원본/C.MOV"]);
  want("added", files(d.added), ["1.원본/항공샷/C.mov", "1.원본/F.mov"]);
  want("trimmed", d.trimmed.map(r => [r.file, r.starts, r.ends]), [["1.원본/A.MOV", 0, -.5]]);
  want("speed", d.speed.map(r => r.speed), [[1, 2]]);
  want("moved", files(d.moved), ["1.원본/E.MOV"]);
  const k = d.captions.korean;
  want("captions kept", k.same, 1);
  want("captions reworded", k.reworded, [["물을 많이 넣어 주세요", "물을 많이 넣어요"]]);
  want("captions removed", k.removed, ["지워질 자막"]);
  want("captions added", k.added, ["마지막에 파", "국 끓이는 법"]);
  want("captions moved", k.lower_by, -.1);
  want("effect sounds", [d.sounds.effect.added, d.sounds.effect.removed], [["ding.mp3"], []]);
  want("music gain", d.sounds.music.db, [-20, -26]);
  want("laid over", d.laid_over, { added: ["풍선.png"], removed: [] });
  want("colour layer", d.colour_layers, [{}, { "Lumetri Color": 1 }]);
  const same = compare(new Reader(a).cut("02.국_2"), new Reader(a).cut("02.국_2"));
  want("the same cut twice", [same.kept, same.untouched, same.removed, same.added], [1, 5, [], []]);
  const empty = new Reader(a).cut("02.빈칸_2");
  want("a place left open", [empty.seconds, empty.blank], [6, 3]);
  want("lines to read", say(d).includes("kept: 55%"), true);
}

async function keeping(a, b, root) {
  const records = ["--records", root], go = (...args) => run(...args, ...records), starts = async (name, wanted, ...args) => want(name, (await go(...args)).slice(0, wanted.length), wanted);
  const broken = path.join(root, "broken.prproj");
  await starts("wrong category", "stopped:", "handoff", a, "soup", "02.국_2");
  await starts("a project that is not there", "stopped: no project", "handoff", path.join(root, "no.prproj"), "recipe", "02.국_2");
  write(broken, "no project");
  want("a broken project", (await go("handoff", broken, "recipe", "02.국_2")).includes("is no whole Premiere project"), true);
  await starts("handoff", "handed over: 26.01.02_국, 10.0", "handoff", a, "recipe", "02.국_2");
  await starts("a second handoff", "stopped:", "handoff", a, "recipe", "02.국_2");
  await starts("a handoff again", "handed over", "handoff", a, "recipe", "02.국_2", "--again", "--trial", "the pot is seen before the face");
  await starts("a handoff again without a trial", "handed over", "handoff", a, "recipe", "02.국_2", "--again");
  want("the trial stays without a new one", (await go("trials")).includes("tried: the pot is seen before the face"), true);
  await starts("results need a key", "stopped:", "results", "26.01.02_국", "12000");
  await starts("results of an unknown video", "stopped:", "results", "26.09.09_국", "views=1");
  await starts("pending", "26.01.02_국: recipe", "pending");
  await starts("a retrospective without records", "stopped:", "retrospective");
  await starts("wrong final sequence", "stopped:", "finish", "26.01.02_국", b, "02.국_9");
  // The editor's project lies elsewhere, so the first cut comes from the records.
  fs.rmSync(path.join(path.dirname(a), "handoff.json"));
  want("finish", (await go("finish", "26.01.02_국", b, "02.국_3")).includes("kept: 55%"), true);
  want("nothing pending", await go("pending"), "");
  await starts("a handoff after the end", "stopped:", "handoff", a, "recipe", "02.국_2", "--again");
  const video = n => path.join(root, "videos", `26.01.0${n}_국.md`), file = video(2), text = read(file), at = text.indexOf("# Results");
  want("sections of the record", ["state: finished", "kept: 0.55", "# Trial\n\nthe pot is seen", "# Why", "# Points", "# Results"].filter(h => !text.includes(h)), []);
  write(file, `${text.slice(0, at)}- \`shorter-captions\` (taste): "짧게" (user)\n\n${text.slice(at)}`);
  for (const n of [3, 4]) write(video(n), `${text.replaceAll("26.01.02", `26.01.0${n}`).slice(0, at)}- \`shorter-captions\` (fault): again\n- \`once\`: only here\n\n# Results\n`);
  want("results", (await go("results", "26.01.02_국", "views=12000", "note=organic, 7 days")).split("\n")[1].slice(14), "views=12000, note=organic, 7 days");
  await go("results", "26.01.02_국", "views=30000", "days=14");
  want("results stay in their section", read(file).trimEnd().split("\n").slice(-2), read(file).split("\n").filter(l => l.includes("views=")));
  want("results of a record without the title of the section", [(await go("results", "26.01.03_국", "views=5")).includes("views=5"), read(video(3)).split("# Results").length], [true, 2]);
  const tried = await go("trials", "recipe");
  want("trials", ["26.01.02_국 (recipe, finished, kept 0.55)", "earned", "views=30000, days=14", "nothing yet"].filter(w => !tried.includes(w)), []);
  want("trials of another category", await go("trials", "story"), "no records\n");
  await starts("points", "- `shorter-captions`: often in recipe, 3 videos (recipe 3), fault and taste", "points");
  want("a point without a kind", (await go("points")).includes("`once`: seen, 2 videos (recipe 2), unsorted"), true);
  want("points of another category", await go("points", "story"), "no open points\n");
  const retro = await go("retrospective");
  want("retrospective", ["read: 26.01.04_국", "## Trials and what they earned", "views=30000"].filter(w => !retro.includes(w)), []);
  const settled = path.join(root, "retrospectives", fs.readdirSync(path.join(root, "retrospectives"))[0]);
  want("an undecided point stays open", (await go("points")).includes("shorter-captions"), true);
  write(settled, `${read(settled)}- \`shorter-captions\` -> changed: recipe.md\n`);
  const left = await go("points");
  want("a settled point is closed, another stays", [left.includes("shorter-captions"), left.includes("once")], [false, true]);
}

// Behaves like the database: an older version is refused, a deleted text is kept, and a record that comes back goes on counting.
class Shared {
  rows = new Map(); gone = new Map();
  async list() { return [...this.rows].map(([p, r]) => ({ path: p, version: r.version })); }
  async read(paths) { return paths.filter(p => this.rows.has(p)).map(p => ({ path: p, ...this.rows.get(p) })); }
  async add(p, body, who) { if (this.rows.has(p)) return undefined; const version = (this.gone.get(p)?.version ?? 0) + 1; this.rows.set(p, { body, version, changed_by: who }); return version; }
  async remove(p, version) { if (this.rows.get(p)?.version !== version) return false; this.gone.set(p, this.rows.get(p)); return this.rows.delete(p); }
  async removed(paths) { return paths.filter(p => this.gone.has(p)); }
  async change(p, body, version, who) { if (this.rows.get(p)?.version !== version) return undefined; this.rows.set(p, { body, version: version + 1, changed_by: who }); return version + 1; }
}

async function sharing(temp) {
  const db = new Shared(), [a, b] = ["a", "b"].map(n => path.join(temp, "mac", n)), p = "videos/26.01.02_국.md", none = { sent: [], fetched: [], removed: [], differ: [] };
  const set = (root, body) => write(path.join(root, p), body), get = root => read(path.join(root, p));
  set(a, "one");
  want("a new record is sent", await sync(a, db, "a"), { ...none, sent: [p] });
  want("another Mac fetches it", [await sync(b, db, "b"), get(b)], [{ ...none, fetched: [p] }, "one"]);
  want("nothing to do", [await sync(a, db, "a"), await sync(b, db, "b")], [none, none]);
  set(b, "two");
  await sync(b, db, "b");
  want("a change travels", [await sync(a, db, "a"), get(a)], [{ ...none, fetched: [p] }, "two"]);
  set(a, "two, a"); set(b, "two, b");
  await sync(a, db, "a");
  want("a change on both sides is kept apart", [await sync(b, db, "b"), get(b), db.rows.get(p).body, read(path.join(b, ".theirs", p))], [{ ...none, differ: [`${p}, changed by a`] }, "two, b", "two, a", "two, a"]);
  want("it stays apart until someone joins it", [(await sync(b, db, "b")).differ.length, db.rows.get(p).body], [1, "two, a"]);
  set(b, "two, a, b");
  set(a, "two, a again"); await sync(a, db, "a");
  want("joined with an old text", await settle(b, db, p).catch(e => e.message.includes("changed again by a")), true);
  set(b, "two, a again, b");
  await settle(b, db, p);
  want("the joined text is sent and fetched", [await sync(b, db, "b"), await sync(a, db, "a"), get(a)], [{ ...none, sent: [p] }, { ...none, fetched: [p] }, "two, a again, b"]);
  fs.rmSync(path.join(a, p));
  want("a record lost here comes back", [await sync(a, db, "a"), get(a)], [{ ...none, fetched: [p] }, "two, a again, b"]);
  want("names of folders", await settle(a, db, "../x.md").catch(e => e instanceof Stop), true);
  db.rows.set("../x.md", { body: "x", version: 1, changed_by: "?" });
  want("a place outside the records is not written", [await sync(a, db, "a"), fs.existsSync(path.join(a, "..", "x.md"))], [none, false]);
  const late = Object.assign(new Shared(), { rows: db.rows, change: async (...args) => { db.rows.set(p, { body: "meanwhile", version: 99, changed_by: "c" }); return Shared.prototype.change.apply(db, args); } });
  set(a, "mine");
  want("changed elsewhere in the same moment", [await sync(a, late, "a"), db.rows.get(p).body, get(a)], [{ ...none, differ: [`${p}, changed by c`] }, "meanwhile", "mine"]);
}

async function deleting(temp) {
  const db = new Shared(), [a, b, c] = ["a", "b", "c"].map(n => path.join(temp, "gone", n)), p = "videos/26.01.04_찜.md", none = { sent: [], fetched: [], removed: [], differ: [] };
  const set = (root, body) => write(path.join(root, p), body), has = root => fs.existsSync(path.join(root, p)), refused = (root, place, words) => remove(root, db, place).then(() => false, e => e instanceof Stop && e.message.includes(words));
  set(a, "one");
  for (const root of [a, b, c]) await sync(root, db, "x");
  want("a deletion of nothing", [await refused(a, "videos/none.md", "no record"), await refused(a, "../x.md", "no record")], [true, true]);
  set(b, "two"); await sync(b, db, "b");
  want("a text that was not seen here is not deleted", [await refused(a, p, "not the same"), has(a), db.rows.size], [true, true, 1]);
  await sync(a, db, "a");
  want("changed in the same moment", [await remove(a, Object.assign(Object.create(db), { remove: async () => false }), p).catch(e => e.message.includes("in this moment")), has(a)], [true, true]);
  await remove(a, db, p);
  want("deleted here and in the database, and kept there", [has(a), db.rows.size, db.gone.get(p).body, await sync(a, db, "a")], [false, 0, "two", none]);
  want("another Mac lets go of it", [await sync(b, db, "b"), has(b), await sync(b, db, "b")], [{ ...none, removed: [p] }, false, none]);
  set(c, "three");
  want("changed on another Mac after the deletion: it goes back in", [await sync(c, db, "c"), db.rows.get(p)], [{ ...none, sent: [p] }, { body: "three", version: 3, changed_by: "c" }]);
  want("and comes back everywhere", [await sync(a, db, "a"), read(path.join(a, p))], [{ ...none, fetched: [p] }, "three"]);
  want("an empty database empties no Mac", [await sync(a, new Shared(), "a"), has(a)], [none, true]);
}

// What Claude Code runs by itself when a session begins (true) and after each answer (false).
async function unasked(temp) {
  const db = new Shared(), [a, b] = ["a", "b"].map(n => path.join(temp, "auto", n)), p = "videos/26.01.03_탕.md", quiet = { lines: [], act: false };
  const set = (root, body) => write(path.join(root, p), body), get = root => read(path.join(root, p));
  const down = new Proxy({}, { get: () => async () => { throw new Error("the database was asked"); } });
  set(a, "by hand");
  want("a record written by hand is seen", unsent(a), [p]);
  want("it is sent after the answer", [await keep(a, db, false, "a"), db.rows.get(p).body, unsent(a)], [quiet, "by hand", []]);
  want("nothing changed, nobody asked", await keep(a, down, false, "a"), quiet);
  want("a session that begins fetches", [await keep(b, db, true, "b"), get(b)], [quiet, "by hand"]);
  set(a, "by hand, a"); set(b, "by hand, b");
  await keep(a, db, false, "a");
  const held = await keep(b, db, false, "b");
  want("a change on two Macs makes Claude go on once", [held.act, held.lines.length, held.lines[0]?.includes("by a on another"), held.lines[0]?.includes(`settle ${p}`)], [true, 1, true, true]);
  want("and not after every answer", await keep(b, db, false, "b"), quiet);
  const told = await keep(b, db, true, "b");
  want("the next session is told of it", [told.act, told.lines.length, db.rows.get(p).body, get(b)], [false, 1, "by hand, a", "by hand, b"]);
  set(b, "by hand, a, b");
  await settle(b, db, p);
  want("the joined text goes out by itself", [await keep(b, db, false, "b"), db.rows.get(p).body], [quiet, "by hand, a, b"]);
  // Two sessions of one Mac finish at once and both send the same text: the second finds its version taken.
  const twice = Object.assign(new Shared(), { rows: db.rows, change: async (...args) => { await Shared.prototype.change.apply(db, args); return Shared.prototype.change.apply(db, args); } });
  set(b, "sent twice");
  want("two sessions that send the same text do not clash", [await keep(b, twice, false, "b"), db.rows.get(p).body, unsent(b)], [quiet, "sent twice", []]);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "records-"));
try {
  const job = path.join(temp, "jobs", "26.01.02_[시험]국", "2.프로젝트"), a = path.join(job, "[시험]국_1.prproj"), b = path.join(temp, "final.prproj");
  fs.mkdirSync(job, { recursive: true });
  first(a); last(b);
  comparison(a, b);
  await keeping(a, b, path.join(temp, "experience"));
  await sharing(temp);
  await deleting(temp);
  await unasked(temp);
} finally { fs.rmSync(temp, { recursive: true }); }
console.log(faults.length ? [`${faults.length} faults`, ...faults.map(f => `  ${f}`)].join("\n") : "the records are right");
process.exit(faults.length ? 1 : 0);
