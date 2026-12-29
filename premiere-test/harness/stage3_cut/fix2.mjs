import { openOurs, S, FT, PROJ } from "../lib.mjs"; import { raw } from "../raw2.mjs"; import fs from "node:fs";
const p = await raw(), nf = s => s.normalize("NFC"), one = t => t.replace(/\s+/g, " ").slice(0, 300), F = x => Math.round(x / FT);
const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || nf(n.data.path) !== PROJ || n.data.numSequences !== 11) throw new Error("project " + n.text.slice(0, 200)); };
const maybe = async (n, a, t) => { const r = await p.ask(n, a, t); if (!r.ok) { console.log("  ?", n, one(r.text)); await p.unlock(mine); } return r; };
const V = async () => (await p.must("get_full_sequence_info", { clip_limit: 50, track_type: "video" })).videoTracks, show = T => T.forEach((t, i) => console.log("V" + (i + 1), t.clips.map(c => `${F(c.startSeconds)}-${F(c.endSeconds)}`).join(" ")));
try {
  await openOurs(p, 11); const seq = (await p.must("list_sequences")).find(s => nf(s.name) === "3단계 교육_1"); await p.must("set_active_sequence", { sequence_id: seq.id });
  let T = await V(); if (T.length === 3) { const r = await maybe("add_tracks", { video_tracks: 1 }); console.log("add_tracks", r.ok, one(r.text)); T = await V(); } console.log("tracks", T.length); if (T.length !== 4 || T[0].clips.length !== 10) { show(T); throw new Error("tracks are not as expected"); }
  const P = JSON.parse(fs.readFileSync(S + "/s3/mg/plan.json"));
  for (const c of P.filter(c => c.label || c.s >= 388)) { const r = await maybe("import_mogrt", { mogrt_path: c.out, track_index: c.label ? 3 : 2, start_seconds: c.s * FT, duration_seconds: (c.e - c.s) * FT }); if (!r.ok) console.log("  at", c.text); }
  T = await V(); show(T);
  for (const c of T[2].clips) await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Position", value: [0.5, 0.672] });
  for (const c of T[3].clips) { const lab = F(c.startSeconds) === 985; await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Scale", value: lab ? 90 : 52 }); await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Position", value: [0.5, lab ? 0.672 : 0.712] }); }
  fs.rmSync(S + "/s3/fr", { recursive: true, force: true }); fs.mkdirSync(S + "/s3/fr"); let k = 0;
  for (const f of [25, 110, 220, 305, 360, 420, 460, 510, 600, 712, 800, 920, 1030, 1073]) { const r = await p.ask("export_frame", { output_path: `${S}/s3/fr/${String(k++).padStart(2, "0")}.png`, time_seconds: f * FT }); if (!r.ok) console.log(f, one(r.text)); }
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
