import { open, S, FT, nf, one } from "./lib.mjs"; import { C, MORE } from "./plan3.mjs"; import fs from "node:fs";
const { p, mine, maybe, tracks, go, bin, items } = await open(), f = s => Math.round(s * 60000 / 1001);
try {
  const src = await items("원본"); let sub; const w = o => { if (Array.isArray(o)) o.forEach(w); else if (o && typeof o === "object") { if (/IMG_0023/.test(o.name ?? "") && o.nodeId) src["IMG_0023.MOV"] = o.nodeId; if (nf(o.name) === "항공샷" && o.nodeId) sub = o.nodeId; Object.values(o).forEach(w); } };
  w(await p.must("get_bin_contents", { bin_id: await bin("원본"), recursive: true, limit: 200 })); if (!src["IMG_0023.MOV"] && sub) w(await p.must("get_bin_contents", { bin_id: sub, recursive: true, limit: 200 }));
  fs.rmSync(S + "/s2/fr", { recursive: true, force: true }); fs.mkdirSync(S + "/s2/fr/more", { recursive: true }); const shot = async (t, n) => { const r = await p.ask("export_frame", { output_path: `${S}/s2/fr/${n}.png`, time_seconds: t * FT }, 90000); if (!r.ok) console.log(n, one(r.text)); };
  await go("2단계 페인_1"); let A = await tracks("audio");
  for (const a of A[2].filter(a => a.on !== false)) { await maybe("set_effect_property", { node_id: a.id, effect_name: "Volume", property_name: "Level", value: 10 ** ((-5 - 15) / 20) }); const r = await p.ask("get_effect_properties", { node_id: a.id, effect_name: "Volume" }); console.log(a.name, a.s, (r.text.match(/"displayValue": *([-0-9.]+)/) ?? [])[1], "dB"); }
  let n = 0; const V = (await tracks("video"))[0]; console.log("cuts", V.length, "gaps", V.slice(1).filter((c, i) => c.s !== V[i].e).length); for (const c of V) for (const t of [c.s, Math.round((c.s + c.e) / 2), c.e - 1]) await shot(t, String(n++).padStart(2, "0"));
  n = 0; for (const [name, L] of Object.entries(MORE)) {
    await go(name); if ([...await tracks("video"), ...await tracks("audio")].some(t => t.length)) throw new Error(name + " is not empty"); let at = 0;
    for (const [c, a, b] of L) { const id = src[`IMG_${c}.MOV`]; if (!id) throw new Error("no " + c); const len = f(b) - f(a); await p.must("set_item_in_out", { item_id: id, in_seconds: f(a) * FT, out_seconds: (f(a) + len) * FT }); await maybe("overwrite_clip", { item_id: id, start_seconds: at * FT, track_index: 0, audio_track_index: 0 }); at += len; }
    const T = (await tracks("video"))[0], turn = T.find(x => x.name.includes("0023")); if (turn) await maybe("set_effect_property", { node_id: turn.id, effect_name: "Motion", property_name: "Rotation", value: 90 });
    await maybe("set_sequence_display_format", { video_display_format: 107 }); console.log(name, T.length, "of", L.length, "gaps", T.slice(1).filter((c, i) => c.s !== T[i].e).length); for (const c of T) await shot(Math.round((c.s + c.e) / 2), "more/" + String(n++).padStart(2, "0"));
  }
  for (const k of new Set([...C, ...Object.values(MORE).flat()].map(c => c[0]))) await p.ask("clear_item_in_out", { item_id: src[`IMG_${k}.MOV`] }); await p.unlock(mine); await go("2단계 페인_1");
} catch (e) { console.log("STOP", e.message); process.exitCode = 1; } finally { p.close(); }
