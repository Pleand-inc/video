#!/usr/bin/env node
/* Builds the editor's setup for one job: folders, project, bins, sequences and the synced footage.

usage: setup.mjs <work folder> [--topics "1단계 콜아웃,2단계 페인"] [--dry-run]

--topics is only for footage of several videos shot at once. Each topic then gets its own first cut in the bin 장면 정리.

The work folder is named like 26.12.17_[메타광고]닭가슴살 and holds the footage in 1.원본.
Files directly in 1.원본 are the main camera (V1). Files in a folder below it are the second camera (V2).
Main clips lie in the order in which they were shot. Files of 3.자료 go into the bin 자료.
Files are told apart by path, since two cameras often give the same file name. Files that are left out are listed.
When a run fails or is stopped, it removes its own unfinished project.
Never changes footage and never overwrites a project. Finish with check.py, which reads the saved project. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { connect } from "../premiere/client.mjs";
import { syncClips } from "./sync.mjs";

const FOLDERS = ["1.원본", "2.프로젝트", "3.자료", "4.나레이션", "5.썸네일", "6.완성본"];
const BINS = ["원본", "프로젝트", "자료", "효과음", "BGM", "NEST", "기타"];
const TOPIC_BIN = "장면 정리", GUIDE = "07.쇼츠폼";
const VIDEO = /\.(mov|mp4|m4v|mxf)$/i;
// Kinds that were imported in a test. Others are reported, for the editor to add by hand.
const MATERIAL = /\.(mov|mp4|m4v|mxf|png|jpe?g|wav|mp3)$/i;
const FPS = 60000 / 1001, DISPLAY_59_94 = 107;
const FFPROBE = "/opt/homebrew/bin/ffprobe";

const nfc = s => s.normalize("NFC");
const stop = message => { console.error(message); process.exit(1); };
const natural = (a, b) => nfc(a).localeCompare(nfc(b), "ko", { numeric: true });

function options() {
  const [folder, ...rest] = process.argv.slice(2);
  if (!folder || folder.startsWith("--")) stop("usage: setup.mjs <work folder> [--topics a,b] [--dry-run]");
  const unknown = rest.find((a, i) => !["--topics", "--dry-run"].includes(a) && rest[i - 1] !== "--topics");
  if (unknown) stop(`unknown option: ${unknown}`);
  const value = name => { const i = rest.indexOf(name); return i < 0 ? null : rest[i + 1]; };
  return { folder: path.resolve(folder), topics: (value("--topics") ?? "").split(",").map(s => nfc(s.trim())).filter(Boolean),
    dry: rest.includes("--dry-run") };
}

// Every file below a folder, without hidden ones.
function filesIn(root) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => !e.name.startsWith(".")).sort((a, b) => natural(a.name, b.name))
    .flatMap(e => e.isDirectory() ? filesIn(path.join(root, e.name)) : [path.join(root, e.name)]);
}

function footage(folder) {
  const root = path.join(folder, "1.원본"), main = [], second = [], skipped = [];
  for (const file of filesIn(root)) {
    const parts = path.relative(root, file).split(path.sep), skip = reason => skipped.push({ path: file, reason });
    if (!VIDEO.test(file)) skip("not a video");
    else if (parts.length > 2) skip("more than one folder below 1.원본, so its camera is not clear");
    else if (parts.length === 2) second.push({ path: file, bin: nfc(parts[0]), ...facts(file) });
    else main.push({ path: file, bin: null, ...facts(file) });
  }
  const materials = [];
  for (const file of filesIn(path.join(folder, "3.자료")))
    if (MATERIAL.test(file)) materials.push(file); else skipped.push({ path: file, reason: "this kind of file is not imported by setup" });
  // A camera's numbers start again after IMG_9999, so the time of shooting decides. Without it for every clip, the names do.
  const order = main.every(c => c.shot) ? "time of shooting" : "file name";
  if (order === "time of shooting") main.sort((a, b) => a.shot - b.shot || natural(a.path, b.path));
  return { main, second, materials, skipped, order };
}

function facts(file) {
  const r = spawnSync(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration:format_tags=creation_time", "-of", "json", file], { encoding: "utf8" });
  let data = {}; try { data = JSON.parse(r.stdout); } catch { /* reported below */ }
  const seconds = parseFloat(data.streams?.[0]?.duration), shot = Date.parse(data.format?.tags?.creation_time);
  if (!(seconds > 0)) stop(`cannot read ${file}. Is it damaged or not fully copied? Copy it again or take it out of 1.원본, then run this again.`);
  return { seconds, shot: shot > 0 ? shot : null };
}

// Main clips run in the given order. A second-camera clip sits where its sound matches, and when it covers
// several main clips, the gaps between those are kept. What has no certain place goes after the end and is reported.
function layout({ main, second }) {
  const frame = s => Math.round(s * FPS), length = c => Math.floor(c.seconds * FPS);
  const synced = syncClips(main.map(c => c.path), second.map(c => c.path)).map((s, i) => ({ ...s, ...second[i], frames: length(second[i]) }));
  const placed = [], notes = [], late = [];
  const anchor = (s, c) => s.anchors.find(a => a.main === c.path);
  const postpone = (clip, track, reason) => { late.push({ clip, track }); notes.push({ path: clip.path, reason }); };
  let end = 0, busy = 0; // first free frame on V1 and on V2
  main.forEach((c, i) => {
    const frames = length(c), over = synced.filter(s => anchor(s, c));
    const fixed = over.find(s => s.start !== undefined), fresh = over.filter(s => s.start === undefined && !s.late)
      .sort((a, b) => anchor(a, c).offset - anchor(b, c).offset);
    let start = end;
    if (fixed) {
      start = fixed.start - frame(anchor(fixed, c).offset);
      if (start < end) return postpone(c, 0, "its synced place is taken by the main clip before it");
    } else if (fresh.length) {
      const offset = frame(anchor(fresh[0], c).offset);
      start = Math.max(end, busy - offset, -offset);
    } else if (end < busy) {
      // Recorded while a second clip ran, or after it: keep it in the gap only when a later clip closes that gap.
      const open = synced.find(s => s.start !== undefined && s.start + s.frames === busy);
      const next = main.slice(i + 1).map(m => anchor(open, m)).find(Boolean);
      if (!next) start = busy;
      else if (end + frames > open.start - frame(next.offset)) return postpone(c, 0, "not synced and longer than the gap it was recorded in");
      else notes.push({ path: c.path, reason: `lies under ${path.basename(open.path)} without a sync: its sound gave no clear match` });
    }
    placed.push({ path: c.path, bin: c.bin, track: 0, start, frames });
    end = start + frames;
    for (const s of fresh) {
      const { offset, score } = anchor(s, c), at = start + frame(offset);
      if (at < busy) { s.late = true; postpone(s, 1, "overlaps another clip of the second camera"); continue; }
      s.start = at;
      placed.push({ path: s.path, bin: s.bin, track: 1, start: at, frames: s.frames, score });
      busy = at + s.frames;
    }
  });
  for (const s of synced) if (!s.matched) postpone(s, 1, s.reason);
  let tail = Math.max(end, busy);
  for (const { clip, track } of late) {
    const frames = length(clip);
    placed.push({ path: clip.path, bin: clip.bin, track, start: tail, frames, unsynced: true });
    tail += frames;
  }
  for (const track of [0, 1]) {
    const row = placed.filter(c => c.track === track).sort((a, b) => a.start - b.start);
    const bad = row.find((c, i) => c.start < 0 || (i && c.start < row[i - 1].start + row[i - 1].frames));
    if (bad) throw new Error(`the plan puts ${bad.path} over another clip; nothing was built`);
  }
  if (placed.length !== main.length + second.length) throw new Error(`the plan holds ${placed.length} of ${main.length + second.length} clips; nothing was built`);
  return { placed, notes };
}

function sequencesXml(names) {
  const rate = "<rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate>";
  const text = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const video = `<video><format><samplecharacteristics>${rate}<width>1080</width><height>1920</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>${"<track></track>".repeat(3)}</video>`;
  const audio = `<audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>${"<track></track>".repeat(3)}</audio>`;
  return `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4">${names.map((n, i) =>
    `<sequence id="s${i}"><name>${text(n)}</name><duration>0</duration>${rate}<media>${video}${audio}</media></sequence>`).join("")}</xmeml>`;
}

let stopped = null;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => { stopped = signal; });

async function build(job) {
  const bridge = await connect();
  // A signal ends the work before the next step, so that the cleanup below still runs.
  const p = { ...bridge, must: (...a) => { if (stopped) throw new Error(`ended by ${stopped}`); return bridge.must(...a); } };
  let ours = false;
  try {
    // Work in Premiere only when nobody else does.
    const before = await p.ask("get_project_info");
    if (before.ok) throw new Error(`a project is open in Premiere: ${before.data?.path}. Save and close it, then run this again.`);
    if (!/NO_PROJECT_OPEN/.test(before.text)) throw new Error(`Premiere does not answer as expected: ${before.text.slice(0, 300)}`);
    // The tool reports a failure when the path holds Korean, though the project is made. So look, and do not trust the answer.
    const isNewAndEmpty = async () => {
      const now = await p.ask("get_project_info");
      if (!now.ok || nfc(now.data.path) !== nfc(job.working) || now.data.numItems !== 0) throw new Error(`the new project did not open: ${now.text.slice(0, 300)}`);
    };
    ours = true;
    await p.ask("create_project", { path: job.working });
    await isNewAndEmpty();
    await p.unlock(isNewAndEmpty);

    for (const name of BINS) await p.must("create_bin", { name });
    const ids = new Map(); // path of a file -> its item in Premiere
    const bring = async (files, bin) => {
      if (!files.length) return;
      const done = await p.must("import_media", { file_paths: files, target_bin: bin }, 300_000);
      for (const item of done.items) ids.set(nfc(item.mediaPath), item.nodeId);
      const absent = files.filter(f => !ids.has(nfc(f)));
      if (absent.length) throw new Error(`Premiere did not import ${absent.join(", ")}`);
    };
    for (const bin of new Set(job.clips.map(c => c.bin))) {
      if (bin) await p.must("create_bin", { name: bin, parent_bin: "원본" });
      await bring(job.clips.filter(c => c.bin === bin).map(c => c.path), bin ? `원본/${bin}` : "원본");
    }
    await bring(job.materials, "자료");

    const xml = path.join(job.temp, "sequences.xml");
    fs.writeFileSync(xml, sequencesXml(job.sequences));
    await p.must("import_fcp_xml", { path: xml, mode: "into_open_project", target_bin: "프로젝트" }, 120_000);
    const sequences = async () => new Map((await p.must("list_sequences")).map(s => [nfc(s.name), s.id]));
    let made = await sequences();
    const absent = job.sequences.filter(n => !made.has(n));
    if (absent.length) throw new Error(`Premiere did not make these sequences: ${absent.join(", ")}`);

    await p.must("set_active_sequence", { sequence_id: made.get("01.원본") });
    await p.must("set_sequence_display_format", { video_display_format: DISPLAY_59_94 });
    for (const c of job.clips)
      await p.must("overwrite_clip", { item_id: ids.get(nfc(c.path)), start_seconds: c.start / FPS, track_index: c.track, audio_track_index: c.track });
    // 02 starts as a copy of 01 and is cut down to speech afterwards.
    await p.must("duplicate_sequence", { sequence_id: made.get("01.원본") });
    const known = new Set(made.values());
    const copy = (await p.must("list_sequences")).find(s => !known.has(s.id));
    if (!copy) throw new Error("01.원본 was not copied");
    await p.must("rename_project_item", { item_id: copy.id, new_name: job.speech });

    await p.must("import_sequences", { project_path: job.guide.project, sequence_ids: [job.guide.id] }, 120_000);
    made = await sequences();
    if (!made.has(GUIDE)) throw new Error(`${GUIDE} was not imported`);
    await p.must("move_items_to_bin", { item_ids: [made.get(job.speech), made.get(GUIDE)], target_bin: "프로젝트" });
    if (job.topicCuts.length) {
      await p.must("create_bin", { name: TOPIC_BIN, parent_bin: "프로젝트" });
      await p.must("move_items_to_bin", { item_ids: job.topicCuts.map(n => made.get(n)), target_bin: TOPIC_BIN });
    }
    await p.must("save_project");
    await p.must("close_project", { save_first: true });
  } catch (e) {
    if (ours) await discard(bridge, job.working, e);
    throw e;
  } finally { bridge.close(); }
}

const index = project => project.replace(/prproj$/, "prin"); // Premiere keeps its search index beside the project

// Closes and deletes the unfinished project of this run, and nothing else, so that the next run can start.
async function discard(p, working, cause) {
  const isOurs = async () => {
    const now = await p.ask("get_project_info");
    if (now.ok && nfc(now.data.path) !== nfc(working)) throw new Error(`another project is open: ${now.data.path}`);
    return now.ok;
  };
  try {
    if (await isOurs()) {
      await p.unlock(isOurs);
      await p.ask("close_project", { save_first: false });
      if (await isOurs()) throw new Error("Premiere did not close it");
    }
    for (const f of [working, index(working)]) fs.rmSync(f, { force: true });
    cause.message += ". The unfinished project was removed; fix the cause and run this again";
  } catch (e) {
    cause.message += `. The unfinished project ${working} could not be removed (${e.message}): close it in Premiere without saving, delete it and run this again`;
  }
}

async function main() {
  const o = options();
  if (!fs.existsSync(o.folder)) stop(`no such folder: ${o.folder}`);
  if (/\/Library\/CloudStorage\//.test(o.folder)) stop("the work folder is in the shared Drive, which is read only for the harness; use a folder on this Mac");
  const name = nfc(path.basename(o.folder)).replace(/^\d{2,4}\.\d{1,2}\.\d{1,2}[_ ]*/, "");
  const target = path.join(o.folder, "2.프로젝트", `${name}_1.prproj`);
  if (fs.existsSync(target)) stop(`the project exists and is left alone: ${target}`);

  const projects = path.dirname(target), cut = fs.existsSync(projects) ? fs.readdirSync(projects).filter(f => /^setup_\d+\.prproj$/.test(f)) : [];
  if (cut.length) stop(`an earlier run was cut off and left ${cut.join(", ")} in 2.프로젝트. Make sure that nobody works in it, close it in Premiere, delete it and run this again.`);

  const made = FOLDERS.filter(f => !fs.existsSync(path.join(o.folder, f)));
  if (!o.dry) made.forEach(f => fs.mkdirSync(path.join(o.folder, f)));
  const found = footage(o.folder);
  if (!found.main.length) stop(`${made.length} folders ${o.dry ? "would be" : "were"} made. Put the footage into 1.원본 and run this again.`);
  const { placed, notes } = layout(found);
  const speech = `02.${name}_1`, topicCuts = o.topics.map(s => `${s}_1`);
  const firstCuts = topicCuts.length ? topicCuts : [`02.${name}_2`];
  const empty = ["01.원본", ...firstCuts, "03.버리는컷", "04.인서트", "05.인트로", "06.자료"];
  const relative = file => path.relative(o.folder, file), note = n => ({ file: relative(n.path), reason: n.reason });
  const plan = { name, project: target, folders_made: made, topics: topicCuts, speech, order: found.order,
    clips: placed.map(c => ({ file: relative(c.path), track: c.track + 1, start: c.start, frames: c.frames, ...(c.score && { score: c.score }), ...(c.unsynced && { unsynced: true }) })),
    materials: found.materials.map(relative), notes: notes.map(note), skipped: found.skipped.map(note) };
  if (o.dry) { console.log(JSON.stringify(plan, null, 1)); return; }

  const temp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "setup-"));
  const guide = { project: path.join(temp, "guide.prproj") };
  const made07 = spawnSync("python3", ["-I", path.join(import.meta.dirname, "guide.py"), guide.project], { encoding: "utf8" });
  if (made07.status !== 0) throw new Error(`${GUIDE} was not made: ${made07.stderr}`);
  guide.id = made07.stdout.trim();
  // Premiere's tool takes a Korean project name for a failure, so the project gets its name after it is closed.
  const working = path.join(o.folder, "2.프로젝트", `setup_${process.pid}.prproj`);
  await build({ working, temp, clips: placed, materials: found.materials, sequences: empty, topicCuts, speech, guide });
  const tone = spawnSync("python3", ["-I", path.join(import.meta.dirname, "tone.py"), working], { encoding: "utf8" });
  if (tone.status !== 0) throw new Error(`the colour settings were not applied to ${working}: ${tone.stderr}`);
  fs.renameSync(working, target);
  if (fs.existsSync(index(working))) fs.renameSync(index(working), index(target));
  fs.writeFileSync(path.join(o.folder, "2.프로젝트", "setup.json"), JSON.stringify(plan, null, 1));
  console.log(`made ${target}\n${placed.length} clips in the order of their ${found.order}, ${found.materials.length} files in 자료`);
  plan.notes.forEach(n => console.log(`  not synced: ${n.file}: ${n.reason}`));
  plan.skipped.forEach(n => console.log(`  left out: ${n.file}: ${n.reason}`));
}

main().catch(e => stop(`stopped: ${e.message}`));
