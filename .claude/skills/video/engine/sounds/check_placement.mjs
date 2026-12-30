#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { command, nfc, round, Stop } from "../base.mjs";
import { mayFetch } from "../drive.mjs";
import { FRAME, TICKS } from "../project.mjs";
import { AS_PLAYED, ffmpeg, most, several, values, withCopy } from "./measure.mjs";
import { catalog, pick } from "./pick.mjs";

const USAGE = `Place every usable sound as pick.mjs says, render it, and measure where it hits and how loud it peaks.

usage: check_placement.mjs <library folder> [part/of] [seconds] [frames off] [skip the first N]      for example 1/3 50

Passes when the peak is -18 dB within 0.5 dB (1 dB for a section of a long sound, whose peaks are kept per half second) and, within 2 frames of the picture change, the sound
is as loud as its loudest moment within 4 dB. A sound with several equal hits may land on any of them.
"frames off" places every sound wrongly on purpose, to see that the check notices.
A section of a long sound starts on the picture change, so only its peak is checked.`;

const FPS = TICKS / FRAME, AT = 10, STEP = .01, WORKERS = 3;

async function check(file, row, sounds, off) {
  try {
    if (!file) throw new Stop("not in the library");
    const [{ place, gain_db }] = pick({ file: row.path, at: AT }, sounds).sounds, delay = round((place.sequence_start_frame + off) / FPS * 48000);
    const chain = `${AS_PLAYED}atrim=${place.source_in_s}:${place.source_out_s},asetpts=PTS-STARTPTS,volume=${gain_db}dB,adelay=${delay}S:all=1,asetnsamples=480,astats=metadata=1:reset=1,ametadata=print:file=-`;
    const { stdout, stderr } = await withCopy(file, copy => ffmpeg("-v", "error", "-t", String(place.source_out_s + .2), "-i", copy, "-vn", "-af", chain, "-f", "null", "-"));
    const level = values(stdout, "Overall.RMS_level"), peak = round(most(values(stdout, "Overall.Peak_level")), 1);
    if (!level.length) throw new Stop(`nothing was rendered: ${stderr.trim().slice(0, 160)}`);
    if (row.needs_a_section) return { path: row.path, peak, below: null };
    const near = level.slice(round((AT - 2 / FPS) / STEP), round((AT + 2 / FPS) / STEP) + 1);
    return { path: row.path, peak, below: round(most(level) - Math.max(-120, ...near), 1) };
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    return { path: row.path, peak: null, below: null, error: e.message };
  }
}

export async function main([library, share = "1/1", seconds = 50, off = 0, skip = 0, ...more]) {
  const [part, of] = share.split("/").map(Number);
  if (!library || more.length || !(part >= 1 && part <= of) || ![seconds, off, skip].every(n => Number.isFinite(Number(n)))) throw new Stop(USAGE);
  mayFetch();
  const sounds = catalog(), rows = sounds.slice(Number(skip)).filter((_, i) => i % of === part - 1), begun = Date.now();
  const files = new Map(fs.readdirSync(library, { recursive: true }).map(f => [nfc(f), path.join(library, f)]));
  const done = await several(WORKERS, rows, Number(seconds), row => check(files.get(row.path), row, sounds, Number(off)));
  const bad = done.filter(r => r.error || Math.abs(r.peak + 18) > (r.below === null ? 1 : .5) || r.below > 4);
  console.log(`part ${part}/${of}: ${rows.length} sounds, ${done.length} checked, ${done.length - bad.length} passed, ${Math.round((Date.now() - begun) / 1000)} s`);
  if (!Number(off)) for (const r of bad) console.log(`  failed: ${r.path} | peak ${r.peak} | below its loudest ${r.below} | ${r.error ?? ""}`);
  return done;
}

await command(import.meta, async args => { await main(args); });
