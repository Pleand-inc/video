import { openOurs, connect, S, J, FT, PROJ } from "../lib.mjs"; import fs from "node:fs";
const p = await connect(), nf = s => s.normalize("NFC"), one = t => t.replace(/\s+/g, " ").slice(0, 260);
const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || nf(n.data.path) !== PROJ || n.data.numSequences !== 11) throw new Error("project " + n.text.slice(0, 200)); };
const maybe = async (n, a, t) => { const r = await p.ask(n, a, t); if (!r.ok) { console.log("  ?", n, one(r.text)); await p.unlock(mine); } return r; };
const tracks = async () => { const o = {}; for (const t of ["video", "audio"]) o[t] = (await p.must("get_full_sequence_info", { clip_limit: 50, track_type: t }))[t + "Tracks"]; return o; };
const F = x => Math.round(x / FT), flat = (T, i) => T[i].clips.map(c => ({ id: c.nodeId, name: nf(c.name), s: F(c.startSeconds), e: F(c.endSeconds), i: F(c.inPointSeconds) }));
// clip, start in the source (s), start and end in the sequence (frames), zoom, centre
const C = [["2919", 81.2, 0, 50, 1.35, .6, .43], ["2919", 83.0, 50, 170, 2.0, .5, .46], ["2916", 40.2, 170, 275, 1.45, .42, .62], ["2916", 44.6, 275, 335, 2.2, .3, .65], ["HEAT", 0, 335, 539, 1, .5, .5], ["2916", 904.2, 539, 665, 1.5, .5, .68], ["2916", 869.7, 665, 760, 1.4, .5, .74], ["2919", 85.6, 760, 850, 2.0, .47, .45], ["2916", 50, 850, 985, 1.3, .42, .62], ["2916", 912.0, 985, 1075, 1.3, .45, .76]];
const X = [["s3_underline", 48, 16], ["s3_flick", 167, 20], ["microwave_hum", 172, 160], ["s3_sulky", 275, 19], ["s3_match", 407, 66], ["s3_dudung", 484, 29], ["s3_crunch", 540, 30], ["s3_doong", 895, 65], ["microwave_ding", 985, 90]];
try {
  await openOurs(p, 11); const seq = (await p.must("list_sequences")).find(s => nf(s.name) === "3단계 교육_1"); await p.must("set_active_sequence", { sequence_id: seq.id });
  let T = await tracks(); console.log("tracks", T.video.length, T.audio.length, "clips", [...T.video, ...T.audio].map(t => t.clips.length).join()); if ([...T.video, ...T.audio].some(t => t.clips.length)) throw new Error("the sequence is not empty");
  const root = await p.must("list_project_items"), bin = n => root.find(x => nf(x.name) === n).nodeId, items = async n => { const o = {}; const c = await p.must("get_bin_contents", { bin_id: bin(n), recursive: true, limit: 200 }); for (const x of c.items) o[nf(x.name)] = x.nodeId; return o; };
  let snd = await items("효과음"), mat = await items("자료"); const heat = "3단계_판이 달아오르는 장면.mov";
  const need = X.map(x => x[0] + ".wav").filter(n => !snd[n]); if (need.length) await maybe("import_media", { file_paths: need.map(n => `${J}/2.프로젝트/효과음/${n}`), target_bin: bin("효과음") }, 90000);
  if (!mat[heat]) await maybe("import_media", { file_paths: [`${J}/3.자료/${heat}`], target_bin: bin("자료") }, 90000);
  snd = await items("효과음"); mat = await items("자료"); const src = await items("원본"); console.log("sounds", Object.keys(snd).length, "material", Object.keys(mat).join()); await p.must("set_active_sequence", { sequence_id: seq.id });
  for (const [c, at, s, e] of C) { const id = c === "HEAT" ? mat[heat] : src[`IMG_${c}.MOV`]; await p.must("set_item_in_out", { item_id: id, in_seconds: F(at) * FT, out_seconds: (F(at) + e - s) * FT }); await maybe("overwrite_clip", { item_id: id, start_seconds: s * FT, track_index: 0, audio_track_index: 2 }); }
  for (const [n, s, L] of X) { const id = snd[n + ".wav"]; await p.must("set_item_in_out", { item_id: id, in_seconds: 0, out_seconds: L * FT }); await maybe("overwrite_clip", { item_id: id, start_seconds: s * FT, track_index: 0, audio_track_index: 1 }); }
  T = await tracks(); const V = flat(T.video, 0);
  for (const [c, at, s, e, z, cx, cy] of C) {
    const v = V.find(x => x.s === s); if (!v) { console.log("missing", c, s); continue; } if (z === 1) continue;
    const W = 1080 * z, H = 1920 * z, x = Math.min(Math.max(cx * W - 540, 0), W - 1080), y = Math.min(Math.max(cy * H - 960, 0), H - 1920);
    await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Scale", value: 100 * z }); await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Position", value: [(540 + (W - 1080) / 2 - x) / 1080, (960 + (H - 1920) / 2 - y) / 1920] });
  }
  for (const a of flat(T.audio, 2)) await maybe("enable_disable_clip", { node_id: a.id, enabled: false });
  for (const id of new Set([...C.map(c => c[0] === "HEAT" ? mat[heat] : src[`IMG_${c[0]}.MOV`]), ...X.map(x => snd[x[0] + ".wav"])])) { const r = await p.ask("clear_item_in_out", { item_id: id }); if (!r.ok) await p.unlock(mine); }
  for (const [t, i] of [["video", 0], ["audio", 1], ["audio", 2]]) console.log(t, i, flat(T[t], i).map(c => `${c.name}:${c.s}-${c.e}@${c.i}`).join(" "));
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
