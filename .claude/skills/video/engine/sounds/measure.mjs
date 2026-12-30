#!/usr/bin/env node
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { command, nfc, round, Stop } from "../base.mjs";
import { mayFetch } from "../drive.mjs";
import { find } from "../tools.mjs";

const USAGE = `Measure every sound effect of the shared library.

usage: measure.mjs <library folder> <measured.json> [seconds]

Reads one file at a time per worker into a temporary folder and deletes that copy.
Files already measured with the same size are skipped, so a stopped run can go on.
Never writes to the library.`;

const KINDS = new Set([".mp3", ".wav", ".m4a", ".mp4", ".aif", ".aiff"]);
const STEP = .01;
const METHOD = 2;       // raise when the way of measuring changes; every file is then measured again
const FLOOR = -120;
const LONG = 6;         // a longer sound is used in sections, so its peak is kept for every half second
// Peaks are read at the rate of the sequence and in float: other formats cut off a peak above 0 dB.
export const AS_PLAYED = "aformat=sample_fmts=fltp,aresample=48000,aformat=sample_fmts=fltp,";
const FFMPEG = find("ffmpeg");

export function ffmpeg(...args) {
  if (!FFMPEG) throw new Stop("ffmpeg is missing. The user installs it with: brew install ffmpeg");
  return new Promise(done => execFile(FFMPEG, ["-hide_banner", "-nostdin", ...args], { maxBuffer: Infinity }, (_, stdout, stderr) => done({ stdout, stderr })));
}

const number = text => { const value = Number(text); return Number.isFinite(value) ? value : FLOOR; };
// The values that ffmpeg printed for one key, one for each step.
export const values = (text, key) => [...text.matchAll(new RegExp(`${key.replaceAll(".", "\\.")}=(\\S+)`, "g"))].map(m => number(m[1]));
export const most = list => list.reduce((a, b) => Math.max(a, b), -Infinity);

// Runs work on every row, a few at a time, and starts nothing new after the limit.
export async function several(workers, rows, seconds, work) {
  const until = Date.now() + seconds * 1000, done = [];
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (next < rows.length && Date.now() < until) { const i = next++; done[i] = await work(rows[i]); } }));
  return done.filter(r => r !== undefined);
}

// Hands a copy of a library file to work and deletes it. The file is read, not cloned, since Drive may keep it online only.
export async function withCopy(file, work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sound-"));
  try {
    const copy = path.join(folder, `sound${path.extname(file).toLowerCase()}`), data = await fs.promises.readFile(file);
    await fs.promises.writeFile(copy, data);
    return await work(copy, data);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}

async function frames(file, chain, ...keys) {
  const { stdout } = await ffmpeg("-v", "error", "-i", file, "-vn", "-af", `${chain},ametadata=print:file=-`, "-f", "null", "-");
  return keys.map(k => values(stdout, k));
}

function median(list) {
  if (!list.length) throw new Error("no median for empty data");
  const sorted = list.toSorted((a, b) => a - b), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

function onsets(level, top) {
  const hits = [];
  let last = -1;
  level.forEach((value, i) => {
    const before = i ? Math.min(...level.slice(Math.max(0, i - 6), i)) : FLOOR;
    if (value > top - 20 && value - before > 9 && value >= Math.max(...level.slice(i, i + 4)) && i * STEP - last > .07) { hits.push(round(i * STEP, 2)); last = i * STEP; }
  });
  return hits;
}

async function measure(file) {
  const { stderr: whole } = await ffmpeg("-i", file, "-vn", "-af", `${AS_PLAYED}astats=measure_perchannel=none,ebur128`, "-f", "null", "-");
  const peak = whole.match(/Peak level dB: (\S+)/)?.[1], loud = number([...whole.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1] ?? FLOOR), channels = whole.match(/Audio:.*?(mono|stereo)/)?.[1] ?? null;
  const mono = "aresample=48000,aformat=channel_layouts=mono,";
  const [level] = await frames(file, `${mono}asetnsamples=480,astats=metadata=1:reset=1`, "lavfi.astats.Overall.RMS_level");
  const top = most(level), heard = level.flatMap((v, i) => v > Math.max(top - 40, -65) ? [i] : []);
  if (!peak || !heard.length) throw new Error("no audible sound");
  const [centroid, flat] = await frames(file, `${mono}aspectralstats=win_size=2048:overlap=0.5:measure=centroid+flatness`, "lavfi.aspectralstats.1.centroid", "lavfi.aspectralstats.1.flatness");
  const first = heard[0], last = heard.at(-1), rise = level.findIndex((v, i) => i >= first && v >= top - 3), hop = 1024 / 48000;
  const inside = centroid.flatMap((_, i) => first * STEP <= i * hop && i * hop <= (last + 1) * STEP && level[Math.min(level.length - 1, Math.trunc(i * hop / STEP))] > top - 30 ? [i] : []);
  const tone = inside.length ? inside.map(i => centroid[i]) : centroid, third = Math.max(1, Math.trunc(tone.length / 3));
  const change = median(tone.slice(-third)) / Math.max(1, median(tone.slice(0, third))), db = number(peak), sections = {};
  if ((last - first + 1) * STEP > LONG) {
    const [parts] = await frames(file, `${AS_PLAYED}asetnsamples=24000,astats=metadata=1:reset=1`, "lavfi.astats.Overall.Peak_level");
    sections.half_second_peaks_db = parts.map(v => round(v, 1));
  }
  return {
    ...sections,
    length: round(level.length * STEP, 2),
    silence_before: round(first * STEP, 2),
    heard_length: round((last - first + 1) * STEP, 2),
    hit_at: round(rise * STEP, 2),
    hits: onsets(level, top).slice(0, 12),
    peak_db: round(db, 1),
    gain_for_peak_minus_18: round(-18 - db, 1),
    loudness_lufs: loud > -70 ? loud : null, // a sound shorter than the 0.4 s that the meter needs has none
    brightness_hz: round(median(tone)),
    noisiness: round(median(inside.length ? inside.map(i => flat[i]) : flat), 3),
    brightness_change: round(change, 2),
    channels,
  };
}

export async function main([library, target, seconds = 50, ...more], workers = 8) {
  if (!target || more.length || !(Number(seconds) > 0)) throw new Stop(USAGE);
  mayFetch();
  const kept = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, "utf8")) : {}, begun = Date.now();
  const files = fs.readdirSync(library, { recursive: true, withFileTypes: true }).filter(e => !e.isDirectory() && !e.name.startsWith(".") && KINDS.has(path.extname(e.name).toLowerCase()))
    .map(e => { const file = path.join(e.parentPath, e.name); return { file, key: nfc(path.relative(library, file)), size: fs.statSync(file).size }; });
  const todo = files.filter(({ key, size }) => { const row = kept[key]; return !row || row.bytes !== size || "error" in row || row.method !== METHOD; }).sort((a, b) => a.size - b.size);
  await several(workers, todo, Number(seconds), ({ file, key }) => withCopy(file, async (copy, data) => {
    const row = { method: METHOD, bytes: data.length, sha1: crypto.createHash("sha1").update(data).digest("hex") };
    try { Object.assign(row, await measure(copy)); } catch (e) { if (e instanceof Stop) throw e; row.error = e.message.slice(0, 160); }
    kept[key] = row;
  }));
  const present = new Set(files.map(f => f.key)), out = Object.keys(kept).filter(k => present.has(k)).sort(), bad = out.filter(k => "error" in kept[k]);
  fs.writeFileSync(target, JSON.stringify(Object.fromEntries(out.map(k => [k, kept[k]])), null, 1));
  console.log(`${files.length} files, ${out.length} measured, ${files.length - out.length} left, ${bad.length} with errors, ${Math.round((Date.now() - begun) / 1000)} s`);
  for (const k of bad) console.log(`  error: ${k} ${kept[k].error}`);
}

await command(import.meta, args => main(args));
