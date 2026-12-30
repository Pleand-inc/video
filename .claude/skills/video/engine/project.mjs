// Reads a saved Premiere project. It reads the file and not Premiere, so a tool that only claimed success is found out.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { SaxesParser } from "saxes";
import { nfc, round, Stop } from "./base.mjs";

export const TICKS = 254016000000;  // Premiere's parts of a second
export const FRAME = 4237833600;    // the same for a frame at 59.94 frames per second

// An element is { tag, at, text, kids }. text is what stands before the first child.
function parse(xml) {
  const top = { kids: [] }, open = [top], parser = new SaxesParser({ position: false });
  const add = t => { const e = open.at(-1); if (e.tag && !e.kids.length) e.text += t; };
  parser.on("error", e => { throw e; });
  parser.on("opentag", n => { const e = { tag: n.name, at: n.attributes, text: "", kids: [] }; open.at(-1).kids.push(e); open.push(e); });
  parser.on("closetag", () => open.pop());
  parser.on("text", add);
  parser.on("cdata", add);
  parser.write(xml).close();
  return top.kids[0];
}

export function* below(e) { for (const k of e.kids) { yield k; yield* below(k); } }

// Elements at a path such as ClipTrackItem/SubClip, or .//Tracks/Track at any depth.
export function all(e, where) {
  const deep = where.startsWith(".//"), [first, ...rest] = where.replace(".//", "").split("/");
  let here = [];
  for (const k of deep ? below(e) : e.kids) if (k.tag === first) here.push(k);
  for (const step of rest) here = here.flatMap(x => x.kids.filter(k => k.tag === step));
  return here;
}
export function one(e, where) {
  if (!e) return undefined;
  if (where.lastIndexOf("/") <= 2 && where.startsWith(".//")) { const tag = where.slice(3); for (const k of below(e)) if (k.tag === tag) return k; return undefined; }
  return all(e, where)[0];
}
export const text = (e, where) => one(e, where)?.text;

export class Project {
  constructor(file) {
    let data;
    try { data = fs.readFileSync(file); } catch (e) {
      if (e.code !== "ENOENT") throw new Stop(`cannot read ${file}: ${e.message}`);
      const folder = path.dirname(file), beside = fs.existsSync(folder) ? fs.readdirSync(folder).filter(n => n.endsWith(".prproj")).sort() : [];
      throw new Stop(`no project ${file}. ${beside.length ? `In that folder there are: ${beside.join(", ")}` : "That folder holds no project"}`);
    }
    try { this.root = parse(zlib.gunzipSync(data).toString("utf8")); } catch {
      throw new Stop(`${file} is no whole Premiere project. It may be another kind of file, or still being saved or copied`);
    }
    this.byId = new Map(this.root.kids.map(e => [e.at.ObjectID ?? e.at.ObjectUID, e]));
  }

  ref(e) { return e && this.byId.get(e.at.ObjectRef ?? e.at.ObjectURef); }

  // Paths of all bins, and of all items with their bin, their name and their file.
  tree() {
    const bins = [], items = [];
    const walk = (node, place) => {
      for (const link of all(node, ".//Items/Item")) {
        const item = this.ref(link);
        // After a rename the item keeps its old name in the file, and Premiere writes the new one to the master clip.
        // The editor's own project shows the same for renamed sequences.
        const master = this.ref(one(item, "MasterClip")), name = nfc(master ? text(master, "Name") : text(item, ".//ProjectItem/Name"));
        if (item.tag === "BinProjectItem") { bins.push([...place, name]); walk(item, [...place, name]); }
        else items.push({ bin: place, name, file: this.file(master) });
      }
    };
    walk(this.root.kids.find(e => e.tag === "RootProjectItem"), []);
    return { bins, items };
  }

  // The media file behind a master clip or a clip in a sequence. Names are no proof: two cameras give the same ones.
  file(holder) {
    const clip = holder && this.ref(one(holder, "Clip") ?? one(holder, "Clips/Clip")), source = this.ref(one(clip, ".//Source")), media = this.ref(one(source, ".//Media"));
    return media ? nfc(text(media, "FilePath")) : null;
  }

  // What every file of the project holds: { frame: ticks of one picture, picture, still, sound, length: ticks }.
  media() {
    const out = new Map();
    for (const e of this.root.kids) {
      const file = e.tag === "Media" && text(e, "FilePath");
      if (!file) continue;
      const video = this.ref(one(e, "VideoStream")), audio = this.ref(one(e, "AudioStream"));
      out.set(nfc(file), { frame: Number(text(video, "FrameRate")) || FRAME, picture: !!video, still: text(video, "IsStill") === "true", sound: !!audio, length: Number(text(video ?? audio, "Duration")) || 0 });
    }
    return out;
  }

  sequences() { return new Map(this.root.kids.filter(e => e.tag === "Sequence").map(e => [nfc(text(e, "Name")), e])); }

  groups(sequence, kind) { return all(sequence, ".//TrackGroup/Second").map(l => this.ref(l)).filter(g => g?.tag === kind + "TrackGroup"); }

  picture(sequence) { const [g] = this.groups(sequence, "Video"); return { size: text(g, ".//FrameRect"), frame: Number(text(g, ".//FrameRate")) }; }

  toneMapped(sequence) { return JSON.parse(text(this.groups(sequence, "Video")[0], "ColorManagementSettings") || "{}").autoToneMapEnabled === true; }

  // [number of the track from 1, item] for every item on the video or audio tracks.
  * items(sequence, kind) {
    for (const group of this.groups(sequence, kind)) {
      let number = 0;
      for (const track of all(group, ".//Tracks/Track")) {
        number++;
        for (const x of all(this.ref(track), ".//ClipItems/TrackItems/TrackItem")) yield [number, this.ref(x)];
      }
    }
  }

  // Track, first frame, frame after the last, name and file of a clip.
  row(track, item) {
    const sub = this.ref(one(item, "ClipTrackItem/SubClip")), at = tag => round(Number(text(item, `ClipTrackItem/TrackItem/${tag}`) || 0) / FRAME);
    return { track, start: at("Start"), end: at("End"), name: sub ? nfc(text(sub, "Name")) : "", file: this.file(sub) ?? "" };
  }

  clips(sequence, kind) {
    return [...this.items(sequence, kind)].map(c => this.row(...c)).sort((a, b) => a.track - b.track || a.start - b.start || a.end - b.end);
  }

  // The effects on an item, in their order.
  effects(item) {
    const chain = this.ref(one(item, "ClipTrackItem/ComponentOwner/Components"));
    return chain ? all(chain, ".//Component").map(c => this.ref(c)).filter(Boolean) : [];
  }

  // Scale and rotation of every picture by its track and start. A clip that nobody changed has no values in the file: 100 and 0.
  looks(sequence) {
    const out = new Map();
    for (const [track, item] of this.items(sequence, "Video")) {
      let scale = 100, turn = 0;
      for (const effect of this.effects(item)) {
        if (!["Motion", "모션"].includes(text(effect, ".//DisplayName"))) continue;
        for (const value of all(effect, ".//Param").map(p => this.ref(p)).filter(Boolean)) {
          const name = text(value, "Name"), number = () => Number(text(value, "StartKeyframe").split(",")[1]);
          if (["Scale", "비율 조정"].includes(name)) scale = number();
          if (["Rotation", "회전"].includes(name)) turn = number();
        }
      }
      const { start } = this.row(track, item);
      out.set(`${track} ${start}`, { scale, turn });
    }
    return out;
  }
}
