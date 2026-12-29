import { openOurs, S, FT, PROJ } from "./lib.mjs"; import { raw } from "./raw.mjs"; import fs from "node:fs";
const p = await raw(), one = t => t.replace(/\s+/g, " ").slice(0, 300);
const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || n.data.path.normalize("NFC") !== PROJ || n.data.numSequences !== 16) throw new Error("project " + n.text.slice(0, 200)); };
try {
  await openOurs(p, 16); const sv = await p.ask("save_project", {}, 90000); console.log("save", sv.ok, one(sv.text)); await p.unlock(mine);
  const q = JSON.parse(fs.readFileSync(S + "/made.json")).find(x => x.name.normalize("NFC").startsWith("1단계")); await p.must("set_active_sequence", { sequence_id: q.id });
  const caps = JSON.parse(fs.readFileSync(S + "/mg/plan.json"));
  for (const [i, c] of caps.entries()) { const e = Math.min(c.e, caps[i + 1]?.s ?? 1095); const r = await p.ask("import_mogrt", { mogrt_path: c.out, track_index: 2, start_seconds: c.s * FT, duration_seconds: (e - c.s) * FT }, 60000); console.log(c.text, r.ok, r.ok ? "" : one(r.text)); if (!r.ok) await p.unlock(mine); }
  const v = await p.must("get_full_sequence_info", { clip_limit: 50, track_type: "video" }); console.log(v.videoTracks[2].clips.map(c => `${Math.round(c.startSeconds / FT)}-${Math.round(c.endSeconds / FT)}`).join(" "));
  const root = await p.must("list_project_items"); console.log(root.map(x => x.name + ":" + x.type).join(", "));
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
