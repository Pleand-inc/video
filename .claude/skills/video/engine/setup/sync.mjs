// Finds where a clip of the second camera belongs, by comparing the sound of both cameras.
import { spawnSync } from "node:child_process";
import { find } from "../tools.mjs";

export const FFMPEG = find("ffmpeg");
const RATE = 8000;          // enough for speech, small enough to hold an hour of sound
const COARSE = 80;          // samples per step of the loudness curve: 10 ms
const FINE = 0.03;          // seconds searched around the coarse result, sample by sample
const FINE_LENGTH = 8;      // seconds of sound compared in the fine search
const MIN_OVERLAP = 3;      // seconds two clips must share
// Strength is similarity times the square root of the shared steps: a chance likeness over a short overlap stays weak.
// Four real camera pairs scored 18 to 32 and their twelve wrong pairings at most 9.1 (2026-12-22).
const MIN_STRENGTH = 12;    // below this the two sounds do not match
const MIN_LEAD = 1.6;       // the best place must be this many times stronger than every other place

function sound(path) {
  const r = spawnSync(FFMPEG, ["-v", "error", "-nostdin", "-i", path, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"],
    { maxBuffer: 2 ** 31 - 1 });
  if (r.status !== 0 || !r.stdout.length) return null;
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~3)));
}

// Loudness in decibels per 10 ms, as change from step to step: this ignores how loud each camera recorded.
function curve(samples) {
  const n = Math.floor(samples.length / COARSE), level = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = i * COARSE; k < (i + 1) * COARSE; k++) sum += samples[k] * samples[k];
    level[i] = 10 * Math.log10(sum / COARSE + 1e-7);
  }
  for (let i = 1; i < n; i++) out[i] = level[i] - level[i - 1];
  return out;
}

// Similarity (-1 to 1) of b placed at "lag" steps after the start of a, over the part they share.
function similarity(a, b, lag, from = 0, to = b.length) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = Math.max(from, -lag), end = Math.min(to, a.length - lag); i < end; i++) {
    const x = a[i + lag], y = b[i];
    ab += x * y; aa += x * x; bb += y * y;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

function match(main, second) {
  const least = Math.round(MIN_OVERLAP * RATE / COARSE), a = main.curve, b = second.curve;
  let best = { strength: 0, lag: 0 }, rival = 0;
  const all = [];
  for (let lag = least - b.length; lag <= a.length - least; lag++) {
    const shared = Math.min(b.length, a.length - lag) - Math.max(0, -lag);
    const strength = similarity(a, b, lag) * Math.sqrt(shared);
    all.push([lag, strength]);
    if (strength > best.strength) best = { strength, lag };
  }
  for (const [lag, strength] of all) if (Math.abs(lag - best.lag) > 20 && strength > rival) rival = strength;
  return { ...best, rival };
}

function refine(main, second, lag) {
  const start = lag * COARSE, reach = Math.round(FINE * RATE), length = FINE_LENGTH * RATE;
  const from = Math.max(0, -start), to = Math.min(second.samples.length, main.samples.length - start, from + length);
  let best = { score: -Infinity, at: start };
  for (let at = start - reach; at <= start + reach; at++) {
    const score = Math.abs(similarity(main.samples, second.samples, at, from, to));
    if (score > best.score) best = { score, at };
  }
  return best.at / RATE;
}

// Returns, for every second clip, each main clip recorded while it ran and its own start in seconds relative to that clip.
// One long second clip can cover several main clips, since the main camera is stopped between takes.
export function syncClips(mainPaths, secondPaths) {
  if (!secondPaths.length) return [];
  const load = path => { const samples = sound(path); return samples && { path, samples, curve: curve(samples) }; };
  const seconds = secondPaths.map(path => ({ path, data: load(path), found: [] }));
  for (const path of mainPaths) {
    const main = load(path); // one long clip in memory at a time
    if (!main) continue;
    for (const s of seconds) {
      if (!s.data) continue;
      const m = match(main, s.data), clear = m.strength >= MIN_STRENGTH && m.strength >= m.rival * MIN_LEAD;
      s.found.push({ main: path, ...m, clear, offset: clear ? refine(main, s.data, m.lag) : null, length: main.samples.length / RATE });
    }
  }
  return seconds.map(({ path, data, found }) => {
    found.sort((x, y) => y.strength - x.strength);
    const no = reason => ({ path, matched: false, anchors: [], reason });
    if (!data) return no("no sound");
    if (!found.length) return no("no main clip with sound");
    const [best] = found, anchors = [];
    if (best.strength < MIN_STRENGTH) return no(`nothing sounds alike (best ${best.strength.toFixed(1)}, needs ${MIN_STRENGTH})`);
    for (const f of found.filter(f => f.clear)) {
      // Two main clips cannot have been recorded at the same moment of the second clip.
      const rival = anchors.find(a => Math.min(a.length - a.offset, f.length - f.offset) - Math.max(-a.offset, -f.offset) > 0.5);
      if (!rival) anchors.push(f);
      else if (rival.strength < f.strength * MIN_LEAD) return no("two main clips fit the same moment equally");
    }
    if (!anchors.length) return no(`two places fit equally (${best.strength.toFixed(1)} and ${best.rival.toFixed(1)})`);
    return { path, matched: true, anchors: anchors.map(a => ({ main: a.main, offset: a.offset, score: +a.strength.toFixed(1) })) };
  });
}
