import { suite, ROOT, FISH } from "./suite.mjs"; import fs from "node:fs";
const s = await suite("B_sequence_cut"); const { T, raw, unlock } = s; await unlock();
const it = await raw("search_project_items", { query: "IMG_" }); const map = {}; const walk = o => { if (o && typeof o === "object") { if (o.name?.startsWith?.("IMG_") && (o.nodeId || o.id)) map[o.name] = o.nodeId ?? o.id; Object.values(o).forEach(walk); } }; walk(it.j); console.log("items", JSON.stringify(map));
const I = n => map[`IMG_${n}.MOV`];
await T("원본으로 시퀀스 만들기", "create_sequence_from_clips", { name: "SHORT_TEST", item_ids: [I(2934), I(2922), I(2925), I(2931)] });
await T("9:16 세로(1080x1920)로 변경", "set_sequence_resolution", { width: 1080, height: 1920 }, async () => { const r = await raw("get_sequence_settings"); return { pass: /1080/.test(r.x) && /1920/.test(r.x), note: r.x.replace(/\s+/g, " ").match(/"(frameSize\w*|width|height)[^,]*,[^,]*/g)?.join(" ") ?? r.x.slice(0, 160) }; });
const q = await raw("get_full_sequence_info", { clip_limit: 50 }); fs.writeFileSync(ROOT + "results/seq0.json", q.x);
const clips = async (type = "video") => { const r = await raw("get_full_sequence_info", { clip_limit: 200, track_type: type }); const out = []; const w = (o, tr) => { if (Array.isArray(o)) o.forEach(x => w(x, tr)); else if (o && typeof o === "object") { const t = o.trackIndex ?? o.index ?? tr; if (o.nodeId && (o.start !== undefined || o.startSeconds !== undefined)) out.push({ id: o.nodeId, name: o.name, tr: t, s: +(o.startSeconds ?? o.start?.seconds ?? o.start), e: +(o.endSeconds ?? o.end?.seconds ?? o.end) }); else Object.values(o).forEach(x => w(x, t)); } }; w(r.j); return out; };
const pr = c => c.map(x => `${x.name.replace("IMG_", "").replace(".MOV", "")}@${x.s.toFixed(2)}-${x.e.toFixed(2)}`).join(" | ");
let v = await clips(); console.log("V", pr(v)); console.log("A", pr(await clips("audio")));
if (v.length) {
  await T("2초 지점 자르기", "split_clip", { time_seconds: 2, track_index: 0, track_type: "video" }, async () => { const n = await clips(); return { pass: n.length === v.length + 1, note: `${v.length}→${n.length} clips: ${pr(n)}` }; });
  v = await clips();
  await T("클립 삭제+빈칸 당기기(리플)", "ripple_delete", { node_id: v[1].id, range_content: "delete" }, async () => { const n = await clips(); const a = await clips("audio"); return { pass: n.length === v.length - 1 && Math.abs(n[1].s - n[0].e) < 0.05, note: `${pr(n)} / audio ${pr(a)}` }; });
  v = await clips();
  await T("클립 길이 다듬기(트림)", "trim_clip", { node_id: v.at(-1).id, new_out_seconds: 2 }, async () => { const n = await clips(); return { pass: n.at(-1).e < v.at(-1).e, note: pr(n) }; });
  await T("전체 트랙 한 번에 자르기", "razor_all_tracks", { time_seconds: 1 }, async () => { const n = await clips(); return { pass: n.length === v.length + 1, note: pr(n) }; });
  await T("인서트 영상 위 트랙(V2)에 얹기", "overwrite_clip", { item_id: I(2938), start_seconds: 1, track_index: 1 }, async () => { const n = await clips(); return { pass: n.some(x => x.name.includes("2938")), note: pr(n) }; });
  await T("시퀀스 복제", "list_sequences", {}, r => ({ pass: r.x.includes("SHORT_TEST"), note: r.x.replace(/\s+/g, " ").slice(0, 200) }));
}
s.done();
