import { suite } from "./suite.mjs"; import { helpers, ID } from "./lib.mjs"; import fs from "node:fs";
const s = await suite("D0_korean_names"); const { raw, unlock } = s; const { clips, pr } = helpers(raw); await unlock();
const all = await clips(); console.log("video clips by track:", JSON.stringify(all.map(x => [x.tr, x.name, x.s.toFixed(1), x.e.toFixed(1), x.id])));
const c0 = all[0], a0 = (await clips("audio"))[0];
for (const [n, c] of [["영상", c0], ["음성", a0]]) { const r = await raw("list_clip_effects", { node_id: c.id }); console.log(`\n${n} effects:`, r.x.replace(/\s+/g, " ").slice(0, 900)); }
const g = all.find(x => /그래픽|Graphic/.test(x.name)); if (g) console.log("\n그래픽:", (await raw("list_clip_effects", { node_id: g.id })).x.replace(/\s+/g, " ").slice(0, 900));
const fx = await raw("list_available_effects"); fs.writeFileSync("../results/effects.json", fx.x); const names = [...fx.x.matchAll(/"(?:name|displayName)":\s*"([^"]+)"/g)].map(m => m[1]); const arr = names.length ? names : (fx.x.match(/"([^"]{2,40})"/g) ?? []);
console.log("\navailable effects", arr.length, "sample:", arr.slice(0, 25).join(", ")); console.log("match:", arr.filter(x => /흐림|모자이크|그림자|모퉁이|색조|변형|Lumetri|블러|Blur|Mosaic|Shadow|Corner|Tint|Transform/i.test(x)).join(" | "));
const tr = await raw("list_available_transitions"); console.log("\ntransitions:", tr.x.replace(/\s+/g, " ").slice(0, 500)); const at = await raw("list_available_audio_transitions"); console.log("audio transitions:", at.x.replace(/\s+/g, " ").slice(0, 300));
s.done();
