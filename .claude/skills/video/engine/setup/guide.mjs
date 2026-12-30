// Makes a project that holds 07.쇼츠폼: the safe-area guides of three channels, one after the other on V1, without the blue background.
// The guides come from the Social Media template that is installed with Premiere. The template itself is only read.
import fs from "node:fs";
import zlib from "node:zlib";
import { FRAME } from "../project.mjs";

const TEMPLATE = "Contents/Resources/TemplateProjects/en_US/Social Media Template Project.prproj";
// The sequence in the template, the name of its guide and the frames that it covers: 30, 60 and 60 s, in the order of the editor.
const CHANNELS = [["Instagram Reel vertical", "instagram", 1798], ["Tiktok vertical", "tiktok", 3596], ["YouTube Shorts vertical", "youtube", 3596]];
const HOST = 2;                         // the channel whose sequence becomes 07; it has three video tracks
const NAME = "07.쇼츠폼";
const CAPTIONS = "d8143ffe-eec4-4d2a-a909-d5f7bf094dc5";    // the media type of caption tracks
const BACKGROUND = 0, GUIDE = 1;        // places of the two layers in every sequence of the template

const exact = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const other = what => new Error(`Premiere's Social Media template is built differently: ${what}`);

class Template {
  constructor(file) { this.text = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8"); }

  block(key) {
    const found = this.text.match(new RegExp(`^\\t<(\\w+) Object(?:U?ID)="${exact(key)}"[\\s\\S]*?^\\t</\\1>`, "gm")) ?? [];
    if (found.length !== 1) throw other(`${found.length} objects ${key}`);
    return found[0];
  }

  // Replaces patterns in one object. Each must be there.
  change(key, ...edits) {
    const old = this.block(key);
    let made = old;
    for (const [pattern, value] of edits) {
      if (!pattern.test(made)) throw other(`no ${pattern} in ${key}`);
      made = made.replace(pattern, value);
    }
    this.text = this.text.replace(old, () => made);
  }

  link(key, tag) {
    const found = this.block(key).match(new RegExp(`<${tag} (?:Index="0" )?Object(?:U?Ref)="([^"]+)"`));
    if (!found) throw other(`no ${tag} in ${key}`);
    return found[1];
  }

  sequence(start) {
    for (const [, key, body] of this.text.matchAll(/^\t<Sequence ObjectUID="([^"]+)"([\s\S]*?)^\t<\/Sequence>/gm)) {
      if (!new RegExp(`^\\t\\t<Name>${exact(start)}`, "m").test(body)) continue;
      const group = body.match(/<Second ObjectRef="(\d+)"/)[1];
      return { key, group, tracks: [...this.block(group).matchAll(/<Track Index="\d+" ObjectURef="([^"]+)"/g)].map(m => m[1]) };
    }
    throw other(`no sequence ${start}`);
  }

  // Makes these the only clips of a track.
  fill(track, items) {
    const rows = items.map((item, i) => `\t\t\t\t\t<TrackItem Index="${i}" ObjectRef="${item}"/>\n`).join("");
    this.change(track, [/(<ClipItems [^>]*>\s*)(<TrackItems [\s\S]*?<\/TrackItems>\s*)?/, (_, head) => head + (rows && `<TrackItems Version="1">\n${rows}\t\t\t\t</TrackItems>\n\t\t\t\t`)]);
  }
}

// Writes the project and returns the id of the sequence, for import_sequences.
export function makeGuide(file) {
  const found = fs.readdirSync("/Applications").filter(n => n.startsWith("Adobe Premiere Pro ")).sort().map(n => `/Applications/${n}/${n}.app/${TEMPLATE}`).filter(f => fs.existsSync(f));
  if (!found.length) throw new Error("Premiere's Social Media template is not installed");
  const t = new Template(found.at(-1)), parts = CHANNELS.map(([start]) => t.sequence(start)), { key: target, group, tracks: own } = parts[HOST], items = [];
  if (own.length !== 3 || parts.some(p => p.tracks.length < 2)) throw other("other tracks than expected");
  let at = 0;
  CHANNELS.forEach(([, name, frames], i) => {
    const item = t.link(parts[i].tracks[GUIDE], "TrackItem"), sub = t.link(item, "SubClip"), clip = t.link(sub, "Clip"), begin = Number(t.block(clip).match(/<InPoint>(\d+)</)[1]);
    t.change(item, [/<Start>\d+<\/Start>/, `<Start>${at * FRAME}</Start>`], [/<End>\d+<\/End>/, `<End>${(at + frames) * FRAME}</End>`]);
    t.change(clip, [/<OutPoint>\d+<\/OutPoint>/, `<OutPoint>${begin + frames * FRAME}</OutPoint>`]);
    t.change(sub, [/<Name>[^<]*<\/Name>/, `<Name>${name}</Name>`]);
    items.push(item);
    at += frames;
  });
  // A clip belongs to one track only: the guides leave their own tracks, and the background goes where a guide was.
  const background = t.link(own[BACKGROUND], "TrackItem");
  parts.forEach((p, i) => t.fill(p.tracks[GUIDE], i ? [] : [background]));
  t.fill(own[BACKGROUND], items);
  t.change(group, [/<FrameRate>\d+<\/FrameRate>/g, `<FrameRate>${FRAME}</FrameRate>`]);
  // The sample caption tracks would bring a bin "Caption styles" into the editor's project.
  const captions = t.block(target).match(new RegExp(`<First>${CAPTIONS}</First>\\s*<Second ObjectRef="(\\d+)"`));
  if (captions) t.change(captions[1], [/[ \t]*<Tracks [\s\S]*?<\/Tracks>\r?\n/, ""]);
  // Premiere shows the name of the master clip in the bin, not the name of the sequence.
  const old = t.block(target).match(/^\t\t<Name>([^<]*)<\/Name>/m)[1];
  t.text = t.text.replaceAll(`>${old}<`, () => `>${NAME}<`);
  t.change(target, [/^\t\t<Name>[^<]*<\/Name>/m, `\t\t<Name>${NAME}</Name>`], [/(<MZ.Sequence.VideoTimeDisplayFormat>)\d+/, "$1107"]);
  fs.writeFileSync(file, zlib.gzipSync(t.text), { flag: "wx" });
  return target;
}
