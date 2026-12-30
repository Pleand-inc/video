#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { strToU8, zipSync } from "fflate";
import { command, Stop } from "../base.mjs";
import { FRAME, Project } from "../project.mjs";
import { makeFootage } from "../setup/make_test_footage.mjs";
import { TEMPLATE } from "./caption.mjs";
import { enter } from "./door.mjs";

const USAGE = `Test the whole way to Premiere: setups and placing by several agents at once, planted faults, a killed agent, a damaged file.

usage: test_premiere.mjs [<caption.mogrt>] [--rounds 2]       exit 0 when every saved file agrees with its plan

Premiere must be open, and runs outside Claude Code's sandbox. Other projects may stay open. It takes two to three minutes, works in a temporary folder and closes
its own projects. Captions are made from the harness's own template, or from the one that is given. Run it once on a new Mac, and after a change in engine/premiere or in setup.mjs.`;

const SEQUENCES = ["02.시험_2", "04.인서트"], FILES = [["1.원본/IMG_9999.MOV", 780], ["1.원본/IMG_0001.MOV", 660], ["1.원본/항공샷/IMG_0002.MOV", 420], ["1.원본/주말촬영/IMG_0003.MOV", 160]];
const HERE = import.meta.dirname, ticks = n => String(n * FRAME);

// Starts a tool of the engine as an agent would.
function agent(tool, ...args) {
  const child = spawn(process.execPath, [path.join(HERE, tool), ...args]);
  let out = "";
  for (const s of [child.stdout, child.stderr]) s.on("data", d => { out += d; });
  return { child, done: new Promise(end => child.on("close", code => end({ code, out: out.trim() }))) };
}

function plan(sequence, seed, template) {
  const next = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, cuts = [], sounds = [], captions = [];
  for (let i = 0, at = 0; i < 40; i++) {
    const [file, long] = FILES[next(4)], length = 12 + next(60), scale = file.includes("0003") ? 50 : 100;
    cuts.push({ file, from: next(long - length), length, at, track: 1, scale, mute: i % 7 === 3 });
    at += length;
  }
  for (let i = 0; i < 6; i++) cuts.push({ file: FILES[next(3)][0], from: next(300), length: 30, at: 40 + i * 150, track: 2, scale: [100, 85.5][i % 2], turn: i % 3 ? 0 : 90, off: i === 4 });
  for (let i = 0; i < 8; i++) sounds.push({ file: "3.자료/ding.wav", from: next(20), length: 10 + next(20), at: 33 + i * 120, track: 3 });
  for (let i = 0; i < 16; i++) captions.push({ text: `자막 ${seed} "${i}" & 끝`, template, at: i * 80, length: 30 + next(50), track: 3 });
  return { sequence, cuts, sounds, captions, replace: true };
}

await command(import.meta, async args => {
  const at = args.indexOf("--rounds"), rounds = at < 0 ? 2 : Number(args.splice(at, 2)[1]), [template = TEMPLATE, ...more] = args;
  if (more.length || !(rounds > 0) || !(template.endsWith(".mogrt") && fs.existsSync(template))) throw new Stop(USAGE);
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "premiere-"))), jobs = ["26.01.02_[시험]시험", "26.01.03_[다른]시험"].map(n => path.join(temp, n)), faults = [];
  const project = job => path.join(job, "2.프로젝트", `${path.basename(job).slice(9)}_1.prproj`);
  const expect = (what, good, found) => { console.log(`${good ? "ok   " : "FAULT"} ${what}`); if (!good) faults.push(`${what}: ${found}`); };
  const lay = (job, n, ...options) => agent("place.mjs", project(job), path.join(temp, `${path.basename(job)}-${n}.json`), ...options);
  const agrees = r => r.code === 0 && r.out.includes("agrees with the plan");
  const door = await enter();
  try {
    makeFootage(jobs[0]);
    fs.cpSync(jobs[0], jobs[1], { recursive: true });
    fs.writeFileSync(path.join(jobs[0], "3.자료", "damaged.png"), "no picture");

    for (const [i, r] of (await Promise.all(jobs.map(j => agent("../setup/setup.mjs", j).done))).entries()) {
      const checked = r.code === 0 && await agent("../setup/check.mjs", jobs[i]).done;
      expect(`setup ${i + 1} of 2 at once`, checked && checked.code === 0, checked ? checked.out : r.out);
    }
    if (faults.length) { console.log(faults.map(f => `  ${f}`).join("\n")); return 1; }

    for (let round = 1; round <= rounds; round++) {
      const work = jobs.flatMap((job, j) => SEQUENCES.map((s, n) => { fs.writeFileSync(path.join(temp, `${path.basename(job)}-${n}.json`), JSON.stringify(plan(s, round * 100 + j * 10 + n, template))); return [job, n]; }));
      const done = await Promise.all(work.map(([job, n]) => lay(job, n).done));
      done.forEach((r, i) => expect(`round ${round}, agent ${i + 1} of 4`, agrees(r), r.out));
    }

    // What Premiere sometimes does without saying so: a clip is not there, or shows another part.
    const [job] = jobs, file = project(job), { cuts, sounds } = JSON.parse(fs.readFileSync(path.join(temp, `${path.basename(job)}-0.json`), "utf8"));
    const spoil = async (what, values) => {
      await door.order("build", { project: file, sequence: SEQUENCES[0], ...values });
      await door.order("save", { project: file });
      const r = await lay(job, 0).done;
      expect(`repaired: ${what}`, agrees(r) && !r.out.includes("(0 laid now"), r.out);
    };
    const [id] = (await door.order("items", { project: file })).items.find(([, f]) => f.normalize("NFC").endsWith("1.원본/IMG_9999.MOV"));
    await spoil("a cut is gone", { remove: [{ kind: "video", track: 0, at: ticks(cuts[5].at) }] });
    await spoil("a sound is gone", { remove: [{ kind: "audio", track: 2, at: ticks(sounds[3].at) }] });
    await spoil("another part of the film", { cuts: [{ id, from: ticks(700), to: ticks(700 + cuts[8].length), at: ticks(cuts[8].at), end: ticks(cuts[8].at + cuts[8].length), track: 0, sound: 0, scale: 100, turn: 0 }] });

    fs.writeFileSync(path.join(temp, `${path.basename(job)}-1.json`), JSON.stringify(plan(SEQUENCES[1], 999, template)));
    const killed = lay(job, 1);
    setTimeout(() => killed.child.kill("SIGKILL"), 2500);
    const behind = await lay(jobs[1], 0).done;
    await killed.done;
    expect("the agent behind a killed one", agrees(behind), behind.out);
    const again = await lay(job, 1).done;
    expect("the killed work, run again", agrees(again), again.out);

    // Another panel makes a bin a second time, puts something into it, and adds one of its own.
    const names = ["원본", "프로젝트", "자료", "효과음", "BGM", "NEST", "기타"], sound = path.join(job, "3.자료", "second.wav");
    fs.copyFileSync(path.join(job, "3.자료", "ding.wav"), sound);
    await door.hold(file);
    const twice = await door.must("create_bin", { name: "BGM" });
    await door.must("create_bin", { name: "다른 패널" });
    await door.must("import_media", { file_paths: [sound], target_bin: twice.nodeId });
    await door.give();
    const tidied = await door.order("bins", { project: file, names });
    await door.order("save", { project: file });
    const { bins, items } = new Project(file).tree(), top = bins.filter(b => b.length === 1).map(b => b[0]);
    expect("bins that another panel made twice are one again", tidied.merged === 1 && names.every(n => top.filter(t => t === n).length === 1) && top.includes("다른 패널")
      && items.filter(i => i.name === "second.wav" && i.bin.join("/") === "BGM").length === 1, JSON.stringify({ tidied, top, items: items.filter(i => i.name === "second.wav") }));

    const foreign = path.join(temp, "after-effects.mogrt");
    fs.writeFileSync(foreign, zipSync({ "definition.json": strToU8("{}"), "project.aegraphic": strToU8("x") }));
    fs.writeFileSync(path.join(temp, `${path.basename(job)}-9.json`), JSON.stringify({ sequence: SEQUENCES[0], captions: [{ text: "자막", template: foreign, at: 0, length: 60, track: 4 }] }));
    const strange = await lay(job, 9).done;
    expect("a caption template of After Effects is refused", strange.code !== 0 && strange.out.includes("After Effects"), strange.out);

    await door.hold(file);
    const bad = path.join(job, "3.자료", "damaged.png"), refused = await door.ask("import_media", { file_paths: [bad], target_bin: "자료" });
    await door.give();
    expect("a damaged file is not imported", !refused.ok && refused.text.includes("damaged"), refused.text);
  } finally {
    const mine = jobs.map(project);
    for (const open of (await door.order("projects")).projects) if (mine.some(f => f.normalize("NFC") === open.normalize("NFC"))) {
      await door.hold(open);
      await door.ask("close_project", { save_first: false });
      await door.give();
    }
    door.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
  console.log(faults.length ? [`${faults.length} faults`, ...faults.map(f => `  ${f}`)].join("\n") : "the way to Premiere is right");
  return faults.length ? 1 : 0;
});
