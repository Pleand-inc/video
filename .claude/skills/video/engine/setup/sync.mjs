// Finds where a clip of the second camera belongs, by comparing the sound of both cameras.
import { spawnSync } from "node:child_process";

const FFMPEG = "/opt/homebrew/bin/ffmpeg";
const RATE = 8000;          // enough for speech, small enough to hold an hour of sound
const COARSE = 80;          // samples per step of the loudness curve: 10 ms
const FINE = 0.03;          // seconds searched around the coarse result, sample by sample
const FINE_LENGTH = 8;      // seconds of sound compared in the fine search
const MIN_OVERLAP = 3;      // seconds two clips must share
const MIN_SCORE = 0.5;      // below this the two sounds do not match
const MIN_LEAD = 0.1;       // the best place must beat every other place by this much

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
  let best = { score: -1, lag: 0 };
  const scores = [];
  for (let lag = least - b.length; lag <= a.length - least; lag++) {
    const score = similarity(a, b, lag);
    scores.push([lag, score]);
    if (score > best.score) best = { score, lag };
  }
  const rival = Math.max(-1, ...scores.filter(([lag]) => Math.abs(lag - best.lag) > 20).map(([, s]) => s));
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

// Returns, for every second clip, the main clip it belongs to and its start in seconds relative to that clip.
export function syncClips(mainPaths, secondPaths) {
  if (!secondPaths.length) return [];
  const load = path => { const samples = sound(path); return samples && { path, samples, curve: curve(samples) }; };
  const seconds = secondPaths.map(path => ({ path, data: load(path), found: [] }));
  for (const path of mainPaths) {
    const main = load(path); // one long clip in memory at a time
    if (!main) continue;
    for (const s of seconds) {
      if (!s.data) continue;
      const m = match(main, s.data);
      s.found.push({ main: path, ...m, offset: m.score >= MIN_SCORE ? refine(main, s.data, m.lag) : null });
    }
  }
  return seconds.map(({ path, data, found }) => {
    found.sort((x, y) => y.score - x.score);
    const [best, next] = found;
    if (!data) return { path, matched: false, reason: "no sound" };
    if (!best) return { path, matched: false, reason: "no main clip with sound" };
    const rival = Math.max(best.rival, next?.score ?? -1), score = +best.score.toFixed(3);
    if (best.score < MIN_SCORE) return { path, matched: false, reason: `nothing sounds alike (best ${score})` };
    if (best.score - rival < MIN_LEAD) return { path, matched: false, reason: `two places fit equally (${score} and ${rival.toFixed(3)})` };
    return { path, matched: true, main: best.main, offset: best.offset, score };
  });
}
