import { suite, ROOT } from "./suite.mjs"; import { helpers } from "./lib.mjs"; const s = await suite("R_leftovers"); const { T, raw, unlock } = s; const { clips, pr } = helpers(raw); await unlock();
const q = (await raw("list_sequences")).j.find(x => x.name === "VIS"); await raw("set_active_sequence", { sequence_id: q.id }); const o = (await clips()).find(x => x.tr === 1);
await T("이미지 길이 다듬기", "trim_clip", { node_id: o.id, new_out_seconds: 0.5 }, async () => ({ pass: Math.abs((await clips()).find(x => x.tr === 1).e - o.s - 0.5) < 0.05, note: pr((await clips()).filter(x => x.tr === 1)) })); await unlock();
const mk = (await raw("get_sequence_markers", {})); console.log("markers:", mk.x.replace(/\s+/g, " ").slice(0, 200)); await T("저장", "save_project"); s.done();
