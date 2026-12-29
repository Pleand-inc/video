import { open, S, FT, nf, one } from "./lib.mjs"; import { C, LOOK, SOUND } from "./plan2.mjs"; import fs from "node:fs";
const { p, mine, maybe, tracks, go, bin, items, show } = await open(), f = s => Math.round(s * 60000 / 1001), key = L => JSON.stringify(L.map(c => [c.name, c.s, c.e, c.on]));
const MORE = {
  "03.버리는컷": [["2944", 30, 33.5], ["2945", 22, 25.5], ["2942", 16.5, 22], ["2943", 27, 28.7], ["2930", 8.5, 12], ["2932", 5, 9], ["2912", 108.4, 112], ["2912", 16.5, 18.4], ["2922", 4.3, 6.5], ["0023", 57.5, 61]],
  "04.인서트": [["2913", 43, 46], ["2929", 96.5, 99.5], ["2930", 22, 26], ["2931", 5.4, 8], ["2916", 44, 48], ["2919", 80.5, 86], ["2920", 104, 107], ["2920", 114, 119], ["2918", 112, 118]],
  "05.인트로": [["2930", 20.8, 24], ["2943", 9, 12], ["2943", 14.5, 18.5], ["2943", 28.7, 31.4], ["2907", 13.6, 16], ["2912", 18, 20.5], ["2929", 76.5, 80], ["2931", 5, 7.5], ["2930", 5.5, 8]] };
try {
  const src = await items("원본"); const w = o => { if (Array.isArray(o)) o.forEach(w); else if (o && typeof o === "object") { if (/IMG_0023/.test(o.name ?? "") && o.nodeId) src["IMG_0023.MOV"] = o.nodeId; if (nf(o.name) === "항공샷" && o.nodeId) sub = o.nodeId; Object.values(o).forEach(w); } }; let sub; w(await p.must("get_bin_contents", { bin_id: await bin("원본"), recursive: true, limit: 200 })); if (!src["IMG_0023.MOV"] && sub) w(await p.must("get_bin_contents", { bin_id: sub, recursive: true, limit: 200 }));
  await go("2단계 페인_1"); const b = await tracks("audio"); const [c, i, s, e, z, cx, cy] = C.find(c => c[2] === 22.4), id = src[`IMG_${c}.MOV`];
  await p.must("set_item_in_out", { item_id: id, in_seconds: f(i) * FT, out_seconds: (f(i) + f(e) - f(s)) * FT }); await maybe("overwrite_clip", { item_id: id, start_seconds: f(s) * FT, track_index: 0, audio_track_index: 2 });
  let V = await tracks("video"); const v = V[0].find(x => x.s === f(s)), W = 1080 * z, H = 1920 * z, x = Math.min(Math.max(cx * W - 540, 0), W - 1080), y = Math.min(Math.max(cy * H - 960, 0), H - 1920); console.log("rice from", v.i, "wanted", f(i));
  await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Scale", value: 100 * z }); await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Position", value: [(540 + (W - 1080) / 2 - x) / 1080, (960 + (H - 1920) / 2 - y) / 1920] });
  let A = await tracks("audio"); await maybe("enable_disable_clip", { node_id: A[2].find(x => x.s === f(s)).id, enabled: false });
  const cap = async (k, s, look, lang) => { const t = V[k].find(x => x.s === s), [z, X, Y] = LOOK[look][lang]; await maybe("set_effect_property", { node_id: t.id, effect_name: "Motion", property_name: "Scale", value: 100 * z }); await maybe("set_effect_property", { node_id: t.id, effect_name: "Motion", property_name: "Position", value: [X, Y - (lang === "ko" ? .135 : .142) * z] }); };
  await cap(2, 0, "hook", "ko"); await cap(3, 0, "hook", "en"); await cap(4, f(3.3), "sniff", "ko");
  A = await tracks("audio"); for (const a of A[2].filter(a => a.on !== false)) { await maybe("set_effect_property", { node_id: a.id, effect_name: "Volume", property_name: "Level", value: 10 ** ((-5 - 15) / 20) }); const r = await p.ask("get_effect_properties", { node_id: a.id, effect_name: "Volume" }); console.log(a.name, a.s, (r.text.match(/"displayValue": *([-0-9.]+)/) ?? [])[1], "dB"); }
  console.log("audio", key(b) === key(await tracks("audio")) ? "same places" : "CHANGED"); V = await tracks("video"); console.log("cuts", V[0].length, "gaps", V[0].slice(1).filter((c, i) => c.s !== V[0][i].e).length, "captions", V[2].length, V[3].length, V[4].length);
  fs.rmSync(S + "/s2/fe", { recursive: true, force: true }); fs.mkdirSync(S + "/s2/fe"); let n = 0; const shot = async t => { const r = await p.ask("export_frame", { output_path: `${S}/s2/fe/${String(n++).padStart(2, "0")}.png`, time_seconds: t * FT }, 90000); if (!r.ok) console.log(t, one(r.text)); };
  for (const t of [0, 60, f(3.8), f(22.5)]) await shot(t);
  for (const [name, L] of Object.entries(MORE)) {
    await go(name); if ([...await tracks("video"), ...await tracks("audio")].some(t => t.length)) throw new Error(name + " is not empty"); let at = 0;
    for (const [c, a, b] of L) { const id = src[`IMG_${c}.MOV`]; if (!id) throw new Error("no " + c); const len = f(b) - f(a); await p.must("set_item_in_out", { item_id: id, in_seconds: f(a) * FT, out_seconds: (f(a) + len) * FT }); await maybe("overwrite_clip", { item_id: id, start_seconds: at * FT, track_index: 0, audio_track_index: 0 }); at += len; }
    const T = (await tracks("video"))[0]; const turn = T.find(x => x.name.includes("0023")); if (turn) await maybe("set_effect_property", { node_id: turn.id, effect_name: "Motion", property_name: "Rotation", value: 90 });
    await maybe("set_sequence_display_format", { video_display_format: 107 }); console.log(name, T.length, "of", L.length, "gaps", T.slice(1).filter((c, i) => c.s !== T[i].e).length); for (const c of T) await shot(Math.round((c.s + c.e) / 2));
  }
  for (const k of new Set([...C, ...Object.values(MORE).flat()].map(c => c[0]))) await p.ask("clear_item_in_out", { item_id: src[`IMG_${k}.MOV`] }); await p.unlock(mine);
  await go("2단계 페인_1"); const sv = await p.ask("save_project", {}, 90000); console.log("save", sv.ok, one(sv.text).slice(0, 120)); await p.unlock(mine);
} catch (e) { console.log("STOP", e.message); process.exitCode = 1; } finally { p.close(); }
