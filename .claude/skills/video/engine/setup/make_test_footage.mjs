#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { command, Stop } from "../base.mjs";
import { find } from "../tools.mjs";

const USAGE = `Make a small work folder that holds the difficult cases of a real job, with known answers.

usage: make_test_footage.mjs <empty or new work folder> [<seed>]       prints the answers

- The main camera's numbers start again: IMG_9999 was shot first, then IMG_0001 and IMG_0002.
- The second camera, in the folder 항공샷, uses the same file names for other clips:
  IMG_0002 starts 3.35 s after the main IMG_9999, IMG_0001 starts 1.20 s before the main IMG_0002, IMG_9999 matches nothing.
  It is quieter and has its own noise.
- IMG_0001 was edited on the phone: its creation_time is that of the export, and only the phone's own field has the shooting time.
- 항공샷/IMG_9999 was shot from above with the phone lying, so it is wider than high.
- 주말촬영 holds a 4K clip of the main camera, stored on its side as a phone does, and its own 항공샷. 서브캠 holds a spare clip, 사진 a photo.
- 1.원본 also holds a photo, a sound file and a proxy, which setup must report and leave out.
- 4.나레이션 holds a recording and a text file.
- 3.자료 holds two pictures of the same name in different folders, a sound file, and a text file to report.

Another seed gives other sounds and the same answers.`;

const RATE = 48000;
// name, sound, start in the sound, length, color, time of shooting
const MAIN = [["IMG_9999", 1, 2.0, 14, "red", "10:00:00"], ["IMG_0001", 2, 2.0, 12, "green", "10:05:00"], ["IMG_0002", 3, 2.0, 10, "blue", "10:10:00"]];
const SECOND = [["IMG_0002", 1, 5.35, 8, "yellow", "10:00:03"], ["IMG_0001", 3, .80, 9, "white", "10:09:59"], ["IMG_9999", null, 0, 5, "gray", "10:20:00"]];
const TRUTH = {
  order: ["IMG_9999.MOV", "IMG_0001.MOV", "IMG_0002.MOV", "주말촬영/IMG_0003.MOV"],
  offsets: { "항공샷/IMG_0002.MOV": ["IMG_9999.MOV", 3.35], "항공샷/IMG_0001.MOV": ["IMG_0002.MOV", -1.20], "항공샷/IMG_9999.MOV": null, "주말촬영/항공샷/IMG_0100.MOV": null },
  scales: { "IMG_9999.MOV": 100, "주말촬영/IMG_0003.MOV": 50, "항공샷/IMG_0002.MOV": 100, "항공샷/IMG_9999.MOV": 100 },
  turned: ["항공샷/IMG_9999.MOV"],
  skipped: ["1.원본/photo.jpg", "1.원본/voice.wav", "1.원본/Proxies/IMG_9999_Proxy.mov", "3.자료/notes.txt", "4.나레이션/captions.txt"],
  others: ["기타 1.원본/서브캠/IMG_7000.MOV", "기타 4.나레이션/line.m4a", "원본/사진 1.원본/사진/plate.jpg"],
  materials: ["3.자료/icon.png", "3.자료/old/icon.png", "3.자료/ding.wav"],
};

// Numbers from 0 to 1 that are the same for the same seed.
function numbers(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}

// Bursts of tone and noise with uneven gaps, like syllables.
function scene(file, seed) {
  const next = numbers(seed), between = (a, b) => a + (b - a) * next(), out = [];
  while (out.length < RATE * 24) {
    const n = Math.trunc(RATE * between(.06, .35)), f = between(120, 420), a = between(.15, .7);
    for (let k = 0; k < n; k++) out.push(a * (.6 * Math.sin(2 * Math.PI * f * k / RATE) + .4 * between(-1, 1)) * Math.sin(Math.PI * k / n));
    for (let k = Math.trunc(RATE * between(.03, .4)); k > 0; k--) out.push(0);
  }
  const data = Buffer.alloc(44 + out.length * 2);
  data.write("RIFF", 0); data.writeUInt32LE(data.length - 8, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(out.length * 2, 40);
  out.forEach((x, i) => data.writeInt16LE(Math.trunc(Math.max(-1, Math.min(1, x)) * 30000), 44 + i * 2));
  fs.writeFileSync(file, data);
}

// Makes the folder and returns the answers.
export function makeFootage(folder, seed = 0) {
  const program = find("ffmpeg"), root = path.join(folder, "1.원본");
  if (!program) throw new Stop("ffmpeg is missing. The user installs it with: brew install ffmpeg");
  if (fs.existsSync(root) && fs.readdirSync(root).some(f => f.endsWith(".MOV"))) throw new Stop(`there is footage already: ${root}`);
  const ffmpeg = (...args) => {
    const r = spawnSync(program, ["-v", "error", "-n", "-nostdin", ...args.map(String)], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr || r.error}`);
  };
  const clip = (target, sound, start, length, color, shot, volume, noise, size = "1080x1920") => ffmpeg("-f", "lavfi", "-i", `color=${color}:s=${size}:r=60000/1001`, "-f", "lavfi", "-i", `anoisesrc=a=${noise}:r=${RATE}`,
    ...sound ? ["-ss", start, "-i", sound] : [], "-t", length, "-filter_complex", sound ? `[2:a]volume=${volume}[x];[x][1:a]amix=2:normalize=0[a]` : "[1:a]anull[a]", "-map", "0:v", "-map", "[a]",
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", RATE, "-ac", 2, "-metadata", `creation_time=2026-01-02T${shot}Z`, target);
  const material = path.join(folder, "3.자료"), narration = path.join(folder, "4.나레이션");
  for (const f of [path.join(root, "항공샷"), path.join(root, "주말촬영/항공샷"), path.join(root, "서브캠"), path.join(root, "사진"), path.join(root, "Proxies"), path.join(material, "old"), narration]) fs.mkdirSync(f, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "footage-"));
  try {
    const sounds = Object.fromEntries([1, 2, 3].map(n => [n, path.join(temp, `${n}.wav`)]));
    for (const [n, file] of Object.entries(sounds)) scene(file, seed * 1000 + n * 77);
    for (const [name, n, start, length, color, shot] of MAIN) clip(path.join(root, `${name}.MOV`), sounds[n], start, length, color, shot, 1, .002);
    const edited = path.join(root, "IMG_0001.MOV"), exported = path.join(temp, "exported.mov");
    ffmpeg("-i", edited, "-c", "copy", "-movflags", "use_metadata_tags", "-metadata", "creation_time=2026-01-02T18:00:00Z", "-metadata", "com.apple.quicktime.creationdate=2026-01-02T19:05:00+0900", exported);
    fs.copyFileSync(exported, edited);
    for (const [name, n, start, length, color, shot] of SECOND) clip(path.join(root, "항공샷", `${name}.MOV`), sounds[n], start, length, color, shot, .3, n ? .01 : .05, n ? "1080x1920" : "1920x1080");
    const upright = path.join(temp, "upright.mov");
    clip(upright, null, 0, 3, "purple", "15:00:00", 1, .05, "3840x2160");
    ffmpeg("-display_rotation", -90, "-i", upright, "-c", "copy", "-map_metadata", 0, "-metadata", "creation_time=2026-01-02T15:00:00Z", path.join(root, "주말촬영/IMG_0003.MOV"));
    clip(path.join(root, "주말촬영/항공샷/IMG_0100.MOV"), null, 0, 2, "black", "15:10:00", 1, .05);
    clip(path.join(root, "서브캠/IMG_7000.MOV"), null, 0, 2, "brown", "16:00:00", 1, .05);
    clip(path.join(root, "Proxies/IMG_9999_Proxy.mov"), sounds[1], 2.0, 14, "red", "10:00:00", 1, .002, "540x960");
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  const make = (source, ...target) => ffmpeg("-f", "lavfi", "-i", source, ...target);
  make("color=orange:s=320x240", "-frames:v", 1, path.join(root, "photo.jpg"));
  make("sine=440:d=1", path.join(root, "voice.wav"));
  make("color=red:s=100x100", "-frames:v", 1, path.join(material, "icon.png"));
  make("color=blue:s=200x200", "-frames:v", 1, path.join(material, "old/icon.png"));
  make("sine=880:d=1", path.join(material, "ding.wav"));
  make("color=white:s=400x300", "-frames:v", 1, path.join(root, "사진/plate.jpg"));
  make("sine=660:d=1", path.join(narration, "line.m4a"));
  fs.writeFileSync(path.join(narration, "captions.txt"), "a line\n");
  fs.writeFileSync(path.join(material, "notes.txt"), "a note\n");
  return structuredClone(TRUTH);
}

await command(import.meta, ([folder, seed = "0", ...more]) => {
  if (!folder || folder.startsWith("-") || more.length || !/^\d+$/.test(seed)) throw new Stop(USAGE);
  console.log(JSON.stringify(makeFootage(folder, Number(seed))));
});
