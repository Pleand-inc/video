import { suite, ROOT } from "./suite.mjs"; import { helpers, ID } from "./lib.mjs"; import fs from "node:fs";
const s = await suite("B1_fps_cut"); const { T, raw, unlock } = s; const { clips, pr, near } = helpers(raw); await unlock();
const q0 = JSON.parse(fs.readFileSync(ROOT + "results/seq0.json")); console.log("default seq", q0.frameRate, "display", q0.videoDisplayFormat);
for (const fps of [60, 30]) {
  await raw("create_sequence_from_clips", { name: "FPS" + fps, item_ids: [ID[2934], ID[2922]] });
  const f = await raw("set_sequence_frame_rate", { frame_rate: fps, fps }); const st = await raw("get_sequence_settings"); console.log(`-- ${fps}: set ${f.ok} ${f.x.replace(/\s+/g, " ").slice(0, 200)} | ${(st.x.match(/"(frameRate|videoFrameRate|videoDisplayFormat\w*|timebase|frameRateSeconds)"[^,}]*/g) ?? []).join(" ")}`);
  for (const t of [1, 3]) await T(`${fps}fps: ${t}초에서 전체 자르기`, "razor_all_tracks", { time_seconds: t }, async () => { const v = await clips(); return { pass: v.some(x => near(x.s, t)), note: pr(v) }; });
  console.log("   now:", pr(await clips()));
}
s.done();
