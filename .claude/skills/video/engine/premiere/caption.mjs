// Makes a caption file with a new text and length from a caption template of the team, and keeps its look.
// Premiere cannot change the text of such a caption once it lies in a sequence: the tools report success and the caption disappears.
import crypto from "node:crypto";
import path from "node:path";
import zlib from "node:zlib";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { Stop } from "../base.mjs";

// The template that comes with the harness, so that captions work on every Mac.
export const TEMPLATE = path.join(import.meta.dirname, "caption.mogrt");

const padded = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]);

// The binary holds a text as its length, its bytes and a zero, and points to it by its distance. The new text goes to the end, and what pointed to the old one points there.
// Only a template with one run of Korean text is understood; any other is refused.
function retext(data, text) {
  const runs = [];
  for (let i = 0; i + 8 < data.length; i += 4) {
    const n = data.readUInt32LE(i);
    if (n < 1 || n > 400 || i + 4 + n >= data.length || data[i + 4 + n] !== 0) continue;
    const found = data.toString("utf8", i + 4, i + 4 + n);
    if (found.includes("\ufffd") || !/[가-힣]/.test(found)) continue;
    const pointers = [];
    for (let k = 0; k < i; k += 4) if (k + data.readUInt32LE(k) === i) pointers.push(k);
    if (pointers.length) runs.push(pointers);
  }
  if (runs.length !== 1 || runs[0].length > 2) return null;
  const old = padded(data), words = Buffer.from(text), length = Buffer.alloc(4);
  length.writeUInt32LE(words.length);
  const out = padded(Buffer.concat([old, length, words, Buffer.alloc(1)]));
  for (const k of runs[0]) out.writeUInt32LE(old.length - k, k);
  return out;
}

function project(data, text) {
  const packed = data[0] === 0x1f && data[1] === 0x8b, xml = (packed ? zlib.gunzipSync(data) : data).toString("utf8");
  let changed = 0;
  const out = xml.replace(/<StartKeyframeValue Encoding="base64" BinaryHash="[^"]*">([^<]+)<\/StartKeyframeValue>/g, (whole, held) => {
    const made = retext(Buffer.from(held, "base64"), text);
    if (!made) return whole;
    changed++;
    return `<StartKeyframeValue Encoding="base64" BinaryHash="${crypto.randomUUID()}${made.length.toString(16).padStart(8, "0")}">${made.toString("base64")}</StartKeyframeValue>`;
  });
  if (changed !== 1) throw new Stop(`this caption template holds ${changed || "no"} Korean texts that can be replaced; one is needed`);
  return packed ? zlib.gzipSync(out) : Buffer.from(out);
}

// template: the bytes of a .mogrt. frames: how long the caption stands, at 59.94 frames per second; Premiere takes the length from the file.
export function caption(template, text, frames) {
  // The previews for the browser of templates make up nine tenths of the file.
  const files = unzipSync(template, { filter: f => !/^thumb.*\.(mp4|png)$/.test(f.name) });
  if (!Object.keys(files).some(n => n.endsWith(".prgraphic"))) throw new Stop("this caption template was made in After Effects, and its text cannot be replaced; one exported from Premiere is needed");
  const about = JSON.parse(strFromU8(files["definition.json"]));
  // Premiere applies the text that stands here when it imports the file, so it must be the same.
  for (const c of about.clientControls ?? []) if (c.type === 6) for (const e of c.value?.strDB ?? []) e.str = text;
  for (const l of Object.values(about.sourceInfoLocalized ?? {})) if (l.duration) l.duration = { scale: 60000, value: frames * 1001 };
  files["definition.json"] = strToU8(JSON.stringify(about));
  for (const name of Object.keys(files)) if (name.endsWith(".prgraphic")) {
    const inner = unzipSync(files[name]);
    for (const n of Object.keys(inner)) if (n.endsWith(".prproj")) inner[n] = project(Buffer.from(inner[n]), text);
    files[name] = zipSync(inner);
  }
  return zipSync(files, { level: 1 });
}
