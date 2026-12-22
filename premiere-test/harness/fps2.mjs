import { suite } from "./suite.mjs"; import { helpers, ID } from "./lib.mjs"; import fs from "node:fs";
const s = await suite("B2_fps_workaround"); const { T, raw, unlock } = s; const { clips, pr, near } = helpers(raw); await unlock();
const props = JSON.parse(fs.readFileSync("../results/tools.json")).find(t => t.name === "set_sequence_display_format").inputSchema.properties; const key = Object.keys(props).find(k => !/idempotency|expected/.test(k) && !/audio/.test(k));
for (const [label, prep] of [["59.94fps + 표시형식 107", async () => raw("set_sequence_display_format", { [key]: 107 })], ["59.94fps + 표시형식 106", async () => raw("set_sequence_display_format", { [key]: 106 })], ["30fps", async () => raw("set_sequence_frame_rate", { frame_rate: 30 })], ["29.97fps", async () => raw("set_sequence_frame_rate", { frame_rate: 29.97 })]]) {
  await raw("create_sequence_from_clips", { name: "W_" + label, item_ids: [ID[2934], ID[2922]] }); const p = await prep(); const st = await raw("get_sequence_settings"); console.log(`-- ${label}: prep ${p.ok ? "ok" : "ERR " + p.x.slice(0, 260)} | display ${st.x.match(/"videoDisplayFormat": (\d+)/)?.[1]} timebase ${st.x.match(/"timebase": "(\d+)"/)?.[1]}`); await unlock();
  for (const t of [1, 3.5]) await T(`${label}: ${t}초 자르기`, "razor_all_tracks", { time_seconds: t }, async () => { const v = await clips(); return { pass: v.some(x => near(x.s, t)), note: pr(v) }; });
}
s.done();
