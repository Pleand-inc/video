#!/usr/bin/env node
import fs from "node:fs";
import { command, nfc, round, Stop } from "../base.mjs";
import { mayFetch } from "../drive.mjs";
import { all, below, one, Project, text, TICKS } from "../project.mjs";
import { Matcher } from "./diff.mjs";

const USAGE = `Read finished cuts from saved Premiere projects and say what a person changed. Needs no Premiere and no footage.

usage: cut.mjs list <project>                                              every cut with its length, to find the final one
       cut.mjs read <project> <sequence>                                   one cut as JSON
       cut.mjs compare <project or handoff.json> <sequence> <project> <sequence>      first cut, then final cut

A cut is what the viewer sees: nested sequences are opened, disabled clips are left out, and of two cameras the upper one counts.
It ends at the first gap of more than a second, because editors keep spare footage behind the finished part.`;

const NEAR = 2 * 1001 / 60000 + 1e-6; // two frames
const PICTURE = /\.(mov|mp4|m4v|mxf|avi|png|jpe?g|gif|psd|ai|webp|heic)$/i;
const PLAIN = new Set(["", "Motion", "모션", "Opacity", "불투명도", "Text", "텍스트", "Shape", "모양", "Group", "그룹"]);
const TITLE = ["Text", "텍스트"];
const FONT = /^(TDTD|Gmarket)\S*$|^\S+-(Thin|Light|Regular|Medium|SemiBold|Bold|ExtraBold|Heavy|Black|Italic|BoldItalic)$/;
const spoken = t => t.replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
const korean = t => /[가-힣]/.test(t);
const shot = file => tail(file).includes("1.원본");
const sum = numbers => numbers.reduce((a, b) => a + b, 0);
// A clip in a nested sequence has the track of the nest first and its own after it.
const higher = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
const count = rows => { const n = new Map(); for (const r of rows) n.set(r, (n.get(r) ?? 0) + 1); return n; };
// What is in the first rows more often than in the others, sorted.
const without = (rows, others) => { const n = count(others); return rows.filter(r => { const left = n.get(r) ?? 0; if (left) n.set(r, left - 1); return !left; }).sort(); };

// The part of a path that is the same on every computer: below the numbered folder of the job, else the name.
export function tail(file) {
  const parts = nfc(file).replaceAll("\\", "/").split("/"), top = parts.findLastIndex(x => /^\d\.(원본|자료|나레이션)$/.test(x));
  return parts.slice(top < 0 ? -1 : top).join("/");
}

// Texts in the binary of a caption. Each stands as its length, its bytes and a zero.
export function strings(data) {
  const out = [], decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (let i = 0; i + 4 < data.length;) {
    const n = data.readUInt32LE(i);
    if (n > 0 && n < 4000 && i + 4 + n < data.length && data[i + 4 + n] === 0) {
      let found = "\0";
      try { found = decoder.decode(data.subarray(i + 4, i + 4 + n)); } catch { /* no text */ }
      if (/^(?:[ \r\n\t]|[^\p{C}\p{Z}])*$/u.test(found)) { out.push(found); i += 4 + n; continue; }
    }
    i++;
  }
  return out;
}

// Text and font. A caption made by changing a copy keeps the old text before the new one, so the last text holds.
// A caption in two styles has its parts apart, and then the name of the layer gives the whole.
function words(found, layer) {
  const texts = found.slice(1).filter(t => !FONT.test(t));
  if (!texts.length) return null;
  const whole = texts.length > 1 && layer && texts.every(t => layer.includes(t.trim()));
  return { text: nfc(whole ? layer : texts.at(-1)).replace(/\s+/g, " ").trim(), font: found[0] };
}

export class Reader {
  constructor(file) {
    this.p = new Project(file);
    this.sequences = this.p.sequences();
    // Premiere writes equal texts once. The others carry only the hash of that one.
    this.binary = new Map();
    for (const e of below(this.p.root)) if (e.tag === "StartKeyframeValue" && e.at.BinaryHash && e.text.trim()) this.binary.set(e.at.BinaryHash, e.text);
  }

  value(effect, names) { return all(effect, ".//Param").map(p => this.p.ref(p)).find(q => q && names.includes(text(q, "Name"))); }

  number(effect, names, usual) {
    const q = this.value(effect, names), found = q && text(q, "StartKeyframe")?.split(",")[1]?.split(":").at(-1);
    return found && !Number.isNaN(Number(found)) ? Number(found) : usual;
  }

  // Where a caption stands from top to bottom, 0 to 1. Good only for telling how far it was moved: caption packs count from different zeros.
  height(title, chain) {
    let y = this.number(title, ["Position", "위치"], null);
    if (y === null) return null;
    for (const names of [["Transform", "변형"], ["Motion", "모션"]])
      for (const c of chain) if (names.includes(text(c, ".//DisplayName"))) {
        const size = this.number(c, ["Scale", "비율 조정", "Scale Height", "비율 조정 높이"], 100) / 100;
        y = this.number(c, ["Position", "위치"], .5) + (y - this.number(c, ["Anchor Point", "기준점"], .5)) * size;
      }
    return y;
  }

  // The captions that an item shows: text, font and height.
  titles(item) {
    const chain = this.p.effects(item);
    return chain.filter(c => TITLE.includes(text(c, ".//DisplayName"))).flatMap(c => {
      const source = this.value(c, ["Source Text", "소스 텍스트"]), held = source && one(source, "StartKeyframeValue");
      const raw = held && (held.text.trim() || this.binary.get(held.at.BinaryHash)), layer = nfc(text(c, ".//InstanceName"));
      const got = raw ? words(strings(Buffer.from(raw, "base64")), layer) : layer ? { text: layer, font: "?" } : null;
      return got?.text ? [{ ...got, y: this.height(c, chain) }] : [];
    });
  }

  // Every enabled clip with its place in the outermost sequence. begin and end cut a nested sequence, rate is its speed.
  * flat(sequence, kind, { start = 0, begin = 0, end = 1e9, rate = 1, level = [], seen = [] } = {}) {
    for (const [track, item] of this.p.items(sequence, kind)) {
      if (text(item, ".//IsMuted") === "true") continue;
      const sub = this.p.ref(one(item, "ClipTrackItem/SubClip")), clip = sub && this.p.ref(one(sub, "Clip"));
      if (!clip) continue;
      const at = (node, tag) => Number(text(node, tag) || 0) / TICKS;
      let a = at(item, ".//TrackItem/Start"), b = at(item, ".//TrackItem/End"), from = at(clip, ".//InPoint"), to = at(clip, ".//OutPoint");
      if (b <= begin || a >= end || b - a <= 0) continue;
      const speed = (to - from) / (b - a);
      from += Math.max(0, begin - a) * speed; to -= Math.max(0, b - end) * speed;
      a = Math.max(a, begin); b = Math.min(b, end);
      const row = { at: start + (a - begin) / rate, to: start + (b - begin) / rate, level: [...level, track], speed: speed * rate,
        item, clip, file: this.p.file(sub) ?? "", name: nfc(text(sub, "Name")), in: from, out: to };
      const source = this.p.ref(one(clip, ".//Source")), inner = source && this.p.ref(one(source, ".//Sequence"));
      if (!inner) yield row;
      else if (!seen.includes(inner.at.ObjectUID) && speed > 0)
        yield* this.flat(inner, kind, { start: row.at, begin: from, end: to, rate: speed * rate, level: row.level, seen: [...seen, inner.at.ObjectUID] });
    }
  }

  cut(name) {
    const sequence = this.sequences.get(nfc(name)), video = [...this.flat(sequence, "Video")], audio = [...this.flat(sequence, "Audio")];
    const pictured = video.filter(r => PICTURE.test(r.file)), titled = video.filter(r => this.p.effects(r.item).some(c => TITLE.includes(text(c, ".//DisplayName"))));
    let end = 0;
    // Captions count too: a shot that is still to be made leaves its place empty under them.
    for (const r of [...pictured, ...titled].sort((a, b) => a.at - b.at)) { if (r.at > end + 1) break; end = Math.max(end, r.to); }
    const inside = rows => rows.filter(r => r.at < end - NEAR).map(r => ({ ...r, to: Math.min(r.to, end) })).sort((a, b) => a.at - b.at || higher(a.level, b.level));
    const images = inside(pictured), shown = this.shown(images), layers = [], captions = [];
    for (const r of inside(video)) {
      const chain = this.p.effects(r.item);
      if (text(r.clip, ".//AdjustmentLayer") === "true") layers.push(...this.names(chain).length ? this.names(chain) : ["empty"]);
      if (chain.some(c => text(c, ".//InstanceName")?.includes("Mister Horse"))) continue; // the helper of a transition pack, not a caption
      captions.push(...this.titles(r.item).map(t => ({ at: r.at, len: r.to - r.at, ...t })));
    }
    const sounds = inside(audio).map(r => ({ at: r.at, len: r.to - r.at, file: tail(r.file), kind: this.kind(r),
      db: round(20 * Math.log10(Math.max(Number(text(r.clip, ".//Gain") || 1), 1e-5)), 1) }));
    const used = new Set(shown.map(r => r.item));
    const pictures = shown.map(r => ({ at: r.at, len: r.to - r.at, file: tail(r.file), speed: r.speed, effects: this.names(this.p.effects(r.item)), in: r.in, out: r.out }));
    return tidy({ sequence: nfc(name), seconds: end, blank: end - sum(pictures.map(p => p.len)), pictures, captions, sounds,
      laid_over: images.filter(r => !used.has(r.item) && !shot(r.file)).map(r => ({ at: r.at, len: r.to - r.at, file: tail(r.file) })),
      colour_layers: Object.fromEntries(count(layers)) });
  }

  // What fills the picture at each moment: the highest footage of the shoot, or the lowest other picture where there is none.
  shown(images) {
    const out = [], edges = [...new Set(images.flatMap(r => [round(r.at, 4), round(r.to, 4)]))].sort((a, b) => a - b);
    for (let i = 1; i < edges.length; i++) {
      const [a, b] = [edges[i - 1], edges[i]], here = images.filter(r => r.at <= a + 1e-3 && r.to >= b - 1e-3);
      if (b - a < 1e-3 || !here.length) continue;
      const shoot = here.filter(r => shot(r.file));
      const r = shoot.length ? shoot.reduce((x, y) => higher(y.level, x.level) > 0 ? y : x) : here.reduce((x, y) => higher(y.level, x.level) < 0 ? y : x);
      const piece = { ...r, at: a, to: b, in: r.in + (a - r.at) * r.speed, out: r.in + (b - r.at) * r.speed }, last = out.at(-1);
      // A cut through a clip that runs on is not seen, so it is no cut.
      if (last && last.file === r.file && Math.abs(last.to - a) < NEAR && Math.abs(last.out - piece.in) < NEAR && Math.abs(last.speed - r.speed) < .01) { last.to = b; last.out = piece.out; }
      else out.push(piece);
    }
    return out;
  }

  names(chain) { return [...new Set(chain.map(c => text(c, ".//DisplayName") ?? ""))].filter(n => !PLAIN.has(n)).sort(); }

  kind(r) {
    const file = nfc(r.file).replaceAll("\\", "/");
    for (const [pattern, kind] of [[/효과음/, "effect"], [/브금|BGM/, "music"], [/나레이션/, "narration"], [/1\.원본/, "camera"]]) if (pattern.test(file)) return kind;
    return { sfx: "effect", music: "music" }[text(r.item, ".//ESP.Tag")] ?? "other";
  }
}

const tidy = x => typeof x === "number" ? round(x, 3) : Array.isArray(x) ? x.map(tidy) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, tidy(v)])) : x;

// Positions of a longest rising run: what stayed in order.
function climb(numbers) {
  const runs = [], longest = rows => rows.reduce((a, b) => b.length > a.length ? b : a, []);
  numbers.forEach((n, i) => runs.push([...longest(runs.filter(r => numbers[r.at(-1)] < n)), i]));
  return new Set(longest(runs));
}

// What the person did to the first cut. kept is the share of its picture time that is still in the final cut.
export function compare(first, last) {
  const same = (a, b) => a.file.toLowerCase() === b.file.toLowerCase(), span = a => [Math.min(a.in, a.out), Math.max(a.in, a.out)];
  const shared = (a, b) => same(a, b) ? Math.max(0, Math.min(span(a)[1], span(b)[1]) - Math.max(span(a)[0], span(b)[0])) : 0;
  const still = a => a.speed === 0 || span(a)[1] - span(a)[0] < 1e-3;
  const A = first.pictures, B = last.pictures, pairs = [], freeA = new Set(A.keys()), freeB = new Set(B.keys());
  const scores = A.flatMap((a, i) => B.map((b, j) => ({ i, j, score: !still(a) && !still(b) ? shared(a, b) : same(a, b) && still(a) && still(b) ? .1 : 0 })));
  scores.sort((x, y) => y.score - x.score || Math.abs(x.i - x.j) - Math.abs(y.i - y.j) || y.i - x.i || y.j - x.j);
  for (const { score, i, j } of scores) if (score > NEAR && freeA.has(i) && freeB.has(j)) { pairs.push([i, j]); freeA.delete(i); freeB.delete(j); }
  pairs.sort((x, y) => x[0] - y[0]);
  let kept = 0;
  for (const a of A) {
    const [lo, hi] = span(a), parts = B.filter(b => shared(a, b) > 0).map(b => [Math.max(lo, span(b)[0]), Math.min(hi, span(b)[1])]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    let reach = lo, total = 0;
    for (const [x, y] of parts) { total += Math.max(0, y - Math.max(x, reach)); reach = Math.max(reach, y); }
    kept += a.len * (hi - lo > 1e-3 ? total / (hi - lo) : Number(B.some(b => same(a, b))));
  }
  const order = climb(pairs.map(([, j]) => j));
  const out = { first: first.sequence, last: last.sequence, seconds: [first.seconds, last.seconds], blank: [first.blank, last.blank], cuts: [A.length, B.length],
    kept: kept / Math.max(1e-6, sum(A.map(a => a.len))), untouched: 0, trimmed: [], speed: [], effects: [], moved: [], removed: [], added: [], split: 0 };
  pairs.forEach(([i, j], n) => {
    const a = A[i], b = B[j], where = { at: [a.at, b.at], file: a.file }, rate = Math.max(.01, Math.abs(a.speed));
    const starts = (span(b)[0] - span(a)[0]) / rate, ends = (span(b)[1] - span(a)[1]) / rate;
    const trimmed = Math.abs(starts) > NEAR || Math.abs(ends) > NEAR, quick = Math.abs(a.speed - b.speed) > .02;
    if (trimmed) out.trimmed.push({ ...where, starts, ends });
    if (quick) out.speed.push({ ...where, speed: [a.speed, b.speed] });
    if (a.effects.join("\n") !== b.effects.join("\n")) out.effects.push({ ...where, effects: [a.effects, b.effects] });
    if (!order.has(n)) out.moved.push(where);
    if (!trimmed && !quick && order.has(n)) out.untouched++;
  });
  const brief = p => ({ at: p.at, len: p.len, file: p.file });
  out.removed = [...freeA].map(i => A[i]).filter(a => !B.some(b => shared(a, b) > NEAR)).map(brief);
  for (const j of freeB) if (A.some(a => shared(a, B[j]) > NEAR)) out.split++; else out.added.push(brief(B[j]));
  out.captions = { korean: captions(first, last, true), other: captions(first, last, false) };
  out.sounds = Object.fromEntries(["camera", "narration", "effect", "music", "other"].map(kind => [kind, sounds(first, last, kind)]));
  const named = cut => cut.laid_over.map(x => x.file.split("/").at(-1));
  out.laid_over = { added: without(named(last), named(first)), removed: without(named(first), named(last)) };
  out.colour_layers = [first.colour_layers, last.colour_layers];
  return tidy(out);
}

const middle = numbers => numbers.length ? numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] : null;

function captions(first, last, language) {
  const [A, B] = [first, last].map(cut => cut.captions.filter(c => korean(c.text) === language)), moves = [];
  const out = { count: [A.length, B.length], same: 0, reworded: [], removed: [], added: [] }, x = A.map(c => spoken(c.text)), y = B.map(c => spoken(c.text));
  for (const { same, a: [a, b], b: [c, d] } of new Matcher(x, y).steps()) {
    if (same) {
      out.same += b - a;
      for (let k = 0; k < b - a; k++) {
        const old = A[a + k], now = B[c + k];
        if (old.y !== null && now.y !== null) moves.push(now.y - old.y);
        if (old.text !== now.text) out.reworded.push([old.text, now.text]);
      }
      continue;
    }
    const rest = Array.from({ length: d - c }, (_, k) => c + k);
    for (let i = a; i < b; i++) {
      const alike = rest.map(j => ({ j, ratio: new Matcher(x[i], y[j]).ratio() })).reduce((p, q) => !p || q.ratio > p.ratio ? q : p, null);
      if (alike?.ratio >= .5) { out.reworded.push([A[i].text, B[alike.j].text]); rest.splice(rest.indexOf(alike.j), 1); }
      else out.removed.push(A[i].text);
    }
    out.added.push(...rest.map(j => B[j].text));
  }
  out.font = [A, B].map(rows => [...count(rows.map(c => c.font))].sort((p, q) => q[1] - p[1]).slice(0, 2));
  out.lower_by = middle(moves);
  out.seconds = [A, B].map(rows => middle(rows.map(r => r.len)));
  return out;
}

function sounds(first, last, kind) {
  const [A, B] = [first, last].map(cut => cut.sounds.filter(s => s.kind === kind)), names = rows => rows.map(s => s.file.split("/").at(-1));
  const out = { count: [A.length, B.length], db: [A, B].map(rows => middle(rows.map(r => r.db))) };
  return kind === "camera" ? out : { ...out, removed: without(names(A), names(B)), added: without(names(B), names(A)) };
}

// The comparison as lines to read. Times are seconds, first cut -> final cut.
export function say(d) {
  const fixed = (x, n) => round(x, n).toFixed(n), signed = (x, n) => (x < 0 ? "-" : "+") + fixed(Math.abs(x), n);
  const pair = (v, f = String) => v.map(x => x === null ? "none" : f(x)).join(" -> "), short = x => fixed(x, 1);
  const some = (rows, f, n = 12) => rows.slice(0, n).map(f).join("; ") + (rows.length > n ? `; and ${rows.length - n} more` : "");
  const names = rows => some([...count(rows)].map(([k, n]) => n > 1 ? `${k} x${n}` : k), String), percent = x => `${fixed(x * 100, 0)}%`;
  const out = [`${d.first} -> ${d.last}`, `length: ${pair(d.seconds, short)} s`, `cuts: ${pair(d.cuts)}`, `kept: ${percent(d.kept)} of the picture time of the first cut`,
    ...Math.max(...d.blank) > .2 ? [`without a picture: ${pair(d.blank, short)} s`] : [], `left as they were: ${d.untouched} cuts; split: ${d.split}`];
  const piece = r => `${short(r.at)} s, ${short(r.len)} s of ${r.file}`;
  for (const [key, f] of [["removed", piece], ["added", piece], ["moved", r => `${pair(r.at, short)} s ${r.file}`],
    ["trimmed", r => `${pair(r.at, short)} s: start ${signed(r.starts, 2)}, end ${signed(r.ends, 2)}`],
    ["speed", r => `${pair(r.at, short)} s: ${pair(r.speed, x => fixed(x, 2) + "x")}`],
    ["effects", r => `${pair(r.at, short)} s: ${r.effects.map(e => e.join("+") || "none").join(" -> ")}`]])
    if (d[key].length) out.push(`${key} (${d[key].length}): ${some(d[key], f)}`);
  for (const [language, c] of Object.entries(d.captions)) {
    if (!Math.max(...c.count)) continue;
    out.push(`${language} captions: ${pair(c.count)}, same ${c.same}, each ${pair(c.seconds, short)} s, font ${c.font.map(f => f[0]?.[0] ?? "none").join(" -> ")}`);
    if (Math.abs(c.lower_by ?? 0) > .01) out.push(`  moved ${c.lower_by > 0 ? "down" : "up"} by ${percent(Math.abs(c.lower_by))} of the picture`);
    for (const [key, f] of [["reworded", r => `"${r[0]}" -> "${r[1]}"`], ["removed", t => `"${t}"`], ["added", t => `"${t}"`]])
      if (c[key].length) out.push(`  ${key} (${c[key].length}): ${some(c[key], f)}`);
  }
  for (const [kind, s] of Object.entries(d.sounds)) {
    if (!Math.max(...s.count)) continue;
    out.push(`${kind} sounds: ${pair(s.count)}, middle gain ${pair(s.db, x => signed(x, 0))} dB`);
    for (const key of ["removed", "added"]) if (s[key]?.length) out.push(`  ${key} (${s[key].length}): ${names(s[key])}`);
  }
  for (const key of ["removed", "added"]) if (d.laid_over[key].length) out.push(`laid over the picture, ${key}: ${names(d.laid_over[key])}`);
  if (d.colour_layers.some(c => Object.keys(c).length))
    out.push(`adjustment layers: ${d.colour_layers.map(c => Object.entries(c).map(([k, n]) => `${k} ${n}`).join(", ") || "none").join(" -> ")}`);
  return out.join("\n");
}

function load(file, sequence) {
  let cuts;
  if (file.endsWith(".json")) {
    if (!fs.existsSync(file)) throw new Stop(`no file ${file}`);
    cuts = new Map(Object.entries(JSON.parse(fs.readFileSync(file, "utf8"))).map(([k, v]) => [k, v.cut]));
    if (cuts.has(nfc(sequence))) return cuts.get(nfc(sequence));
  } else {
    const reader = new Reader(file);
    if (reader.sequences.has(nfc(sequence))) return reader.cut(sequence);
    cuts = reader.sequences;
  }
  throw new Stop(`no sequence ${sequence} in ${file}. It has: ${[...cuts.keys()].join(", ")}`);
}

await command(import.meta, ([what, ...rest]) => {
  mayFetch(); // a project that Drive keeps online only: one small file and no footage
  if (what === "list" && rest.length === 1) {
    const reader = new Reader(rest[0]);
    for (const name of reader.sequences.keys()) {
      const c = reader.cut(name);
      console.log(`${name}: ${round(c.seconds, 1).toFixed(1)} s, ${c.pictures.length} cuts, ${c.captions.length} captions, ${c.sounds.filter(s => s.kind === "effect").length} effect sounds`);
    }
  } else if (what === "read" && rest.length === 2) console.log(JSON.stringify(load(...rest), null, 1));
  else if (what === "compare" && rest.length === 4) console.log(say(compare(load(...rest.slice(0, 2)), load(...rest.slice(2)))));
  else throw new Stop(USAGE);
});
