import { suite, ROOT } from "./suite.mjs"; import { helpers } from "./lib.mjs"; import fs from "node:fs";
const s = await suite("O_adjustment"); const { T, raw, unlock } = s; const p = await raw("get_project_info", {}, 15000); if (!p.ok) { console.log("BLOCKED", p.x.slice(0, 300)); s.done(); process.exit(0); }
const { clips, pr } = helpers(raw); await unlock(); const F = ROOT + "exports/frames/";
const shot = async (n, t) => { fs.rmSync(F + n + ".png", { force: true }); const r = await raw("export_frame", { output_path: F + n + ".png", time_seconds: t }); console.log("   frame", n, r.ok && fs.existsSync(F + n + ".png")); };
let id; const w = o => { if (o && typeof o === "object") { if (/^Adjustment Layer/.test(o.name ?? "") && (o.nodeId ?? o.id)) id ??= o.nodeId ?? o.id; Object.values(o).forEach(w); } }; const r = await raw("search_project_items", { query: "Adjustment" }); w(r.j); console.log("adjustment item", id, id ? "" : r.x.replace(/\s+/g, " ").slice(0, 300));
if (id) { const q = (await raw("list_sequences")).j.find(x => x.name === "WA_MAIN"); await raw("set_active_sequence", { sequence_id: q.id }); await shot("adj_before", 12);
  await T("조정 레이어 우회: 타임라인에 얹기", "overwrite_clip", { item_id: id, start_seconds: 11, track_index: 2 }, async () => { const n = (await clips()).filter(x => x.tr === 2); return { pass: n.length > 0, note: pr(n) }; });
  const a = (await clips()).find(x => x.tr === 2); if (a) { await T("조정 레이어에 효과 걸기", "apply_effect", { node_id: a.id, effect_name: "Tint" }); await shot("adj_after", 12); } }
await T("프로젝트 저장", "save_project"); s.done();
