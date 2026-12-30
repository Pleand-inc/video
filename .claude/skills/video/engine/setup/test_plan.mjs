#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { command, Stop } from "../base.mjs";
import { makeFootage } from "./make_test_footage.mjs";

const USAGE = `Test the plan of setup.mjs on the difficult footage of make_test_footage.mjs. Needs no Premiere.

usage: test_plan.mjs [<seed>]       exit 0 when the plan gives the known answers

Another seed gives footage with other sounds.`;

const FPS = 60000 / 1001;

// What the plan of setup.mjs has wrong.
export function faultsOf(plan, truth) {
  const faults = [], clips = new Map(plan.clips.map(c => [c.file.replace(/^1\.원본\//, ""), c])), show = JSON.stringify;
  const main = [...clips.keys()].filter(c => clips.get(c).track === 1), at = c => clips.get(c).start, end = c => at(c) + clips.get(c).frames;
  const order = main.toSorted((a, b) => at(a) - at(b));
  if (!isDeepStrictEqual(order, truth.order)) faults.push(`main clips in the order ${show(order)} instead of ${show(truth.order)}`);
  for (const [clip, place] of Object.entries(truth.offsets)) {
    const { unsynced } = clips.get(clip);
    if (!place) { if (!unsynced) faults.push(`${clip} was synced, though it matches nothing`); continue; }
    const [partner, seconds] = place, away = at(clip) - at(partner) - seconds * FPS;
    if (unsynced || Math.abs(away) > 1) faults.push(`${clip} lies ${away.toFixed(1)} frames from its true place`);
    const under = main.filter(c => at(c) < end(clip) - 1 && at(clip) < end(c) - 1).sort();
    if (!isDeepStrictEqual(under, [partner])) faults.push(`${clip} covers ${show(under)} instead of ${partner} alone`);
  }
  const turned = [...clips.keys()].filter(c => clips.get(c).turn === 90).sort();
  if (!isDeepStrictEqual(turned, truth.turned)) faults.push(`turned by 90 degrees: ${show(turned)} instead of ${show(truth.turned)}`);
  for (const [clip, scale] of Object.entries(truth.scales)) if (clips.get(clip).scale !== scale) faults.push(`${clip} has the scale ${clips.get(clip).scale} instead of ${scale}`);
  for (const [key, found] of Object.entries({ others: plan.others.map(o => `${o.bin} ${o.file}`), skipped: plan.skipped.map(s => s.file), materials: plan.materials }))
    if (!isDeepStrictEqual(found.toSorted(), truth[key].toSorted())) faults.push(`${key}: ${show(found.toSorted())} instead of ${show(truth[key].toSorted())}`);
  return faults;
}

await command(import.meta, ([seed = "0", ...more]) => {
  if (more.length || !/^\d+$/.test(seed)) throw new Stop(USAGE);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "plan-"));
  let faults;
  try {
    const job = path.join(temp, "26.01.02_plan"), truth = makeFootage(job, Number(seed));
    const r = spawnSync(process.execPath, [path.join(import.meta.dirname, "setup.mjs"), job, "--dry-run"], { encoding: "utf8", maxBuffer: 2 ** 26 });
    if (r.status !== 0) throw new Stop(`setup.mjs ended with ${r.status}: ${r.stderr}`);
    faults = faultsOf(JSON.parse(r.stdout), truth);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  console.log(faults.length ? [`${faults.length} faults`, ...faults.map(f => `  ${f}`)].join("\n") : "the plan is right");
  return faults.length ? 1 : 0;
});
