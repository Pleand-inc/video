import { open, S, J, FT, nf, one } from "./lib.mjs"; import { C, VO, X, M, SOUND, LOOK } from "./plan2.mjs"; import fs from "node:fs";
const { p, mine, maybe, tracks, go, bin, items, show } = await open(), f = s => Math.round(s * 60000 / 1001), key = L => JSON.stringify(L.map(c => [c.name, c.s, c.e]));
try {
  await go("2단계 페인_1"); if ([...await tracks("video"), ...await tracks("audio")].some(t => t.length)) throw new Error("the sequence is not empty");
  const uniq = L => [...new Set(L)], need = { "기타": VO.map(v => `${J}/4.나레이션/임시음성/임시2_${v[0]}.wav`), "효과음": uniq(X.map(x => `${J}/2.프로젝트/효과음/p2_${x[0]}.wav`)), "BGM": M.map(m => `${J}/2.프로젝트/BGM/${m[0]}`) }, have = {};
  for (const [b, files] of Object.entries(need)) { await maybe("import_media", { file_paths: files, target_bin: await bin(b) }, 120000); const h = await items(b); for (const x of files) { const n = nf(x.split("/").pop()); if (!h[n]) throw new Error("not imported: " + n); have[n] = h[n]; } }
  await go("2단계 페인_1"); await maybe("add_tracks", { video_tracks: 2, audio_tracks: 1 }); let V = await tracks("video"), A = await tracks("audio"); if (V.length !== 5 || A.length !== 4) throw new Error(`tracks ${V.length} ${A.length}`);
  const len = Object.fromEntries(fs.readFileSync(S + "/s2/len.txt", "utf8").trim().split("\n").map(l => l.split("|")).map(([n, d]) => [nf(n), Math.floor(+d / FT)]));
  const put = async (id, i, n, at, a) => { await p.must("set_item_in_out", { item_id: id, in_seconds: i * FT, out_seconds: (i + n) * FT }); const r = await maybe("overwrite_clip", { item_id: id, start_seconds: at * FT, track_index: 0, audio_track_index: a }); if (!r.ok) throw new Error("not placed at " + at); };
  for (const [n, s, e] of M) await put(have[nf(n)], 0, f(e) - f(s), f(s), 3);
  for (const [n, s] of X) { const k = nf(`p2_${n}.wav`); await put(have[k], 0, len[k], f(s), 1); }
  for (const [n, s] of VO) { const k = nf(`임시2_${n}.wav`); await put(have[k], 0, len[k], f(s), 0); }
  const before = await tracks("audio"), src = await items("원본");
  for (const [c, at, s, e] of C) await put(src[`IMG_${c}.MOV`], f(at), f(e) - f(s), f(s), 2);
  V = await tracks("video"); A = await tracks("audio"); [0, 1, 3].forEach(i => { if (key(before[i]) !== key(A[i])) throw new Error("A" + (i + 1) + " changed"); });
  for (const [c, at, s, e, z, cx, cy] of C) {
    const v = V[0].find(x => x.s === f(s)); if (!v || v.e !== f(e)) throw new Error("cut at " + s); if (z === 1) continue;
    const W = 1080 * z, H = 1920 * z, x = Math.min(Math.max(cx * W - 540, 0), W - 1080), y = Math.min(Math.max(cy * H - 960, 0), H - 1920);
    await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Scale", value: 100 * z }); await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Position", value: [(540 + (W - 1080) / 2 - x) / 1080, (960 + (H - 1920) / 2 - y) / 1920] });
  }
  for (const a of A[2]) if (!SOUND.includes(a.name.slice(4, 8))) await maybe("enable_disable_clip", { node_id: a.id, enabled: false });
  const P = JSON.parse(fs.readFileSync(S + "/s2/mg2/plan.json")), track = c => ["sniff", "name"].includes(c.look) ? 4 : c.lang === "ko" ? 2 : 3;
  for (const c of [...P].sort((a, b) => a.s - b.s)) { const r = await maybe("import_mogrt", { mogrt_path: c.out, track_index: track(c), start_seconds: c.s * FT, duration_seconds: (c.e - c.s) * FT }); if (!r.ok) throw new Error("caption " + c.text); }
  V = await tracks("video");
  for (const c of P) { const x = V[track(c)].find(x => x.s === c.s); if (!x || x.e !== c.e) { console.log("wrong place", c.text, x?.s, x?.e); continue; } const [z, X0, Y] = LOOK[c.look][c.lang], y = Y - (c.lang === "ko" ? .135 : .142) * z;
    if (z !== 1) await maybe("set_effect_property", { node_id: x.id, effect_name: "Motion", property_name: "Scale", value: 100 * z }); await maybe("set_effect_property", { node_id: x.id, effect_name: "Motion", property_name: "Position", value: [X0, y] }); }
  await maybe("set_sequence_display_format", { video_display_format: 107 }); show(await tracks("video"), "V"); show(await tracks("audio"), "A");
  const pan = A[2].find(a => a.name.startsWith("IMG_2930")); console.log(one((await p.ask("get_effect_properties", { node_id: pan.id, effect_name: "Volume" })).text.slice(250)));
  for (const k of uniq(C.map(c => c[0]))) await p.ask("clear_item_in_out", { item_id: src[`IMG_${k}.MOV`] }); await p.unlock(mine);
} catch (e) { console.log("STOP", e.message); process.exitCode = 1; } finally { p.close(); }
