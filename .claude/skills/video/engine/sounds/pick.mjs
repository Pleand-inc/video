#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { command, round, Stop } from "../base.mjs";

const USAGE = `Offer sounds for one moment of an edit, with the numbers needed to place them.

usage: pick.mjs --moment reveal,caption [--kind impact,drum] [--at 12.40] [--longest 1.5]
                [--used "a.mp3" --used "b.mp3"] [--align hit|start] [--count 6] [--fps 59.94]
       pick.mjs --file "a.mp3" [--section 4.2] [--at 12.40] [--longest 1.5]
       pick.mjs --words

--at is the time in the sequence, in seconds, of the picture change that the sound belongs to.
The tool ranks by meaning and offers several. The choice stays with the editor of the plan.
A long sound is offered as a section of --longest seconds (3 if not given), or from --section START.
Each offer has a peak of -18 dB, for a section the peak of that section. Nothing here says how many sounds a video should have.`;

// Every usable sound, without exact copies.
export const catalog = () => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../knowledge/sounds/catalog.json"), "utf8")).filter(s => s.usable && !s.same_as);

export const known = sounds => ({ moment: [...new Set(sounds.flatMap(s => s.moments))].sort(), kind: [...new Set(sounds.map(s => s.kind))].sort() });

// 59.94 means 60000/1001 frames per second, and 23.976 means 24000/1001.
function rate(value) {
  const near = round(value), film = near * 1000 / 1001;
  return Math.abs(value - film) < .01 && value !== near ? film : value;
}

// Cuts a long sound down and takes the gain from the part that is left.
function section(sound, length, start) {
  const begin = start ?? sound.hit_at, end = Math.min(sound.sound_ends, begin + length);
  if (!(sound.sound_starts <= begin && begin < end)) throw new Stop(`${sound.path}: no sound at ${begin} s; it runs from ${sound.sound_starts} to ${sound.sound_ends} s`);
  const peaks = sound.half_second_peaks_db.slice(Math.trunc(begin / .5), Math.trunc((end - 1e-6) / .5) + 1);
  return { ...sound, sound_starts: begin, sound_ends: end, hit_at: begin, gain_for_peak_minus_18: round(-18 - Math.max(...peaks), 1) };
}

function place(sound, at, align, fps) {
  const frame = s => round(s * fps), end = sound.sound_ends;
  let begin = sound.sound_starts, start = at - ((align === "hit" ? sound.hit_at : begin) - begin);
  if (start < 0) { begin -= start; start = 0; }
  return { sequence_start_frame: frame(start), source_in_s: round(begin, 3), source_out_s: round(end, 3), frames: Math.max(1, frame(end - begin)), hit_frame: frame(at) };
}

export function pick({ moments = [], kinds = [], used = [], align = "hit", count = 6, fps = 59.94, at, longest, file, section: from }, sounds = catalog()) {
  const words = known(sounds), unknown = [...moments.filter(m => !words.moment.includes(m)), ...kinds.filter(k => !words.kind.includes(k))];
  if (file && !sounds.some(s => s.path === file)) throw new Stop(`not in the catalog, or a copy or test file: ${file}`);
  if (unknown.length || !(moments.length || kinds.length || file)) throw new Stop(`unknown or missing words: ${unknown.join(", ") || "none given"}. Run pick.mjs --words for the list.`);
  const ranked = [];
  for (const s of sounds) {
    if (file && s.path !== file || kinds.length && !kinds.includes(s.kind)) continue;
    if (longest && s.heard_length > longest && !s.needs_a_section) continue;
    const fits = moments.filter(m => s.moments.includes(m));
    if (moments.length && !fits.length) continue;
    const score = fits.reduce((sum, m) => sum + 3 - .5 * s.moments.indexOf(m), 0) - 2 * used.includes(s.path) - (s.basis === "guess") - .5 * s.needs_a_section;
    ranked.push({ s, fits, score });
  }
  ranked.sort((a, b) => b.score - a.score || a.s.heard_length - b.s.heard_length || (a.s.path < b.s.path ? -1 : 1));
  const offers = ranked.slice(0, count).map(({ s, fits }) => {
    const part = s.needs_a_section ? section(s, longest || 3, file ? from : undefined) : s;
    const note = s.needs_a_section ? "a section of a long sound; another start can be set with --file and --section" : s.basis === "guess" ? "the name leaves doubt; let a person listen" : null;
    return { path: s.path, what: s.what, kind: s.kind, fits, heard_length: s.heard_length, gain_db: part.gain_for_peak_minus_18, used_before: used.includes(s.path),
      ...(note && { note }), ...(at !== undefined && { place: place(part, at, align, rate(fps)) }) };
  });
  return { offered: offers.length, matching: ranked.length, sounds: offers };
}

await command(import.meta, args => {
  const text = { type: "string" };
  let given;
  try {
    given = parseArgs({ args, options: { moment: text, kind: text, at: text, longest: text, used: { type: "string", multiple: true }, align: text, count: text, fps: text,
      words: { type: "boolean" }, file: text, section: text } }).values;
  } catch (e) { throw new Stop(`${e.message}\n\n${USAGE}`); }
  if (given.words) { console.log(JSON.stringify(known(catalog()))); return; }
  for (const key of ["at", "longest", "count", "fps", "section"]) if (given[key] !== undefined) {
    const value = Number(given[key]);
    if (!given[key].trim() || !Number.isFinite(value) || key === "count" && !Number.isInteger(value)) throw new Stop(`--${key} is ${given[key]}, and a number is needed`);
    given[key] = value;
  }
  if (!["hit", "start", undefined].includes(given.align)) throw new Stop(`--align is ${given.align}; it is hit or start`);
  const words = list => (list ?? "").split(",").map(w => w.trim()).filter(Boolean);
  console.log(JSON.stringify(pick({ ...given, moments: words(given.moment), kinds: words(given.kind) }), null, 1));
});
