#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { command, round, Stop } from "../base.mjs";

const USAGE = `Join described.txt (what a sound is) and measured.json (how it sounds) into catalog.json.

usage: catalog.mjs [knowledge folder]

Fails when a file is measured but not described, or described but not measured.`;

const LONG = 6;
const COPIED = ["length", "heard_length", "hit_at", "hits", "peak_db", "gain_for_peak_minus_18", "loudness_lufs", "brightness_hz", "noisiness", "brightness_change", "channels"];

function described(file) {
  const rows = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (line.startsWith("# path") || !line.trim()) continue;
    const parts = line.split(" | "), [kind, moments, what, basis] = parts.splice(-4);
    if (!parts.length) throw new Stop(`this line of described.txt has fewer than five parts: ${line}`);
    rows.set(parts.join(" | "), { kind, moments: moments.split(", "), what, basis });
  }
  return rows;
}

await command(import.meta, args => {
  if (args.length > 1 || args[0]?.startsWith("--")) throw new Stop(USAGE);
  const folder = args[0] ?? path.join(import.meta.dirname, "../../knowledge/sounds");
  const words = described(path.join(folder, "described.txt")), values = JSON.parse(fs.readFileSync(path.join(folder, "measured.json"), "utf8"));
  const silent = Object.keys(values).filter(p => !words.has(p)).sort(), unmeasured = [...words.keys()].filter(p => !Object.hasOwn(values, p)).sort(), broken = Object.keys(values).filter(p => "error" in values[p]);
  if (silent.length || unmeasured.length || broken.length) throw new Stop(`not described: ${silent.join("; ")}\nnot measured: ${unmeasured.join("; ")}\nnot readable: ${broken.join("; ")}`);
  const first = new Map(), out = [];
  for (const place of [...words.keys()].sort()) {
    const v = values[place], row = words.get(place);
    if (!first.has(v.sha1)) first.set(v.sha1, place);
    const twin = first.get(v.sha1);
    out.push({ path: place, ...row, usable: row.kind !== "test", same_as: twin === place ? null : twin, needs_a_section: v.heard_length > LONG,
      sound_starts: v.silence_before, sound_ends: round(Math.min(v.length, v.silence_before + v.heard_length), 2),
      ...Object.fromEntries(COPIED.map(k => [k, v[k]])), ...("half_second_peaks_db" in v && { half_second_peaks_db: v.half_second_peaks_db }) });
  }
  fs.writeFileSync(path.join(folder, "catalog.json"), JSON.stringify(out, null, 1));
  const count = test => out.filter(test).length;
  console.log(`${out.length} sounds, ${count(r => r.usable && !r.same_as)} to choose from, ${count(r => r.same_as)} exact copies, ${count(r => r.needs_a_section)} long, ${count(r => r.basis === "guess")} with a doubtful name`);
});
