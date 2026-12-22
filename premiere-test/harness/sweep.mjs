import { suite, ROOT } from "./suite.mjs"; import { helpers, items } from "./lib.mjs"; import fs from "node:fs";
const s = await suite("I_readonly_sweep"); const { raw, T, unlock, rec } = s; const { clips } = helpers(raw); await unlock(); const I = await items(raw);
const tools = JSON.parse(fs.readFileSync("../results/tools.json")).filter(t => t.annotations?.readOnlyHint); const seqs = (await raw("list_sequences")).j ?? []; const en = seqs.find(x => x.name === "EN_MAIN"); if (en) await raw("set_active_sequence", { sequence_id: en.id });
const v = (await clips())[0]; const A = { node_id: v?.id, item_id: I[2934], sequence_id: en?.id, effect_name: "Motion", property_name: "Scale", time_seconds: 0.5, track_index: 0, track_type: "video", clip_name: v?.name, name: "IMG_2934.MOV", project_item_id: I[2934], clip_node_id: v?.id };
const log = console.log; console.log = () => {}; let skipped = [];
for (const t of tools) { const req = t.inputSchema.required ?? []; if (req.some(k => !(k in A))) { skipped.push(t.name); continue; } await T(t.name, t.name, Object.fromEntries(req.map(k => [k, A[k]])), undefined, 20000); }
console.log = log; const f = rec.filter(r => r.status !== "PASS"); console.log("ran", rec.length, "ok", rec.length - f.length, "| skipped (need special input)", skipped.length); f.forEach(r => console.log("FAIL", r.tool, "::", r.response.replace(/\s+/g, " ").slice(0, 170))); console.log("skipped:", skipped.join(", "));
s.done();
