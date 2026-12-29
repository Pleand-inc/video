import { openOurs, S, FT, PROJ } from "./lib.mjs"; import { raw } from "./raw.mjs"; import fs from "node:fs";
const p = await raw(), one = t => t.replace(/\s+/g, " ").slice(0, 260), made = JSON.parse(fs.readFileSync(S + "/made.json")), later = JSON.parse(fs.readFileSync(S + "/all3.xml.later.json"));
const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || n.data.path.normalize("NFC") !== PROJ || n.data.numSequences !== 16) throw new Error("project " + n.text.slice(0, 200)); };
const sec = v => typeof v === "object" && v ? +(v.seconds ?? v.value) : +v;
const clips = async type => { const o = []; for (let off = 0; ;) { const r = await p.must("get_full_sequence_info", { clip_limit: 50, clip_offset: off, track_type: type }); (r[type + "Tracks"] ?? []).forEach((t, i) => (t.clips ?? []).forEach(c => o.push({ id: c.nodeId, name: c.name, t: (t.index ?? i) + 1, s: Math.round(sec(c.startSeconds) / FT), e: Math.round(sec(c.endSeconds) / FT), on: c.enabled }))); const n = r.pagination?.nextOffset; if (n == null || n <= off) return o; off = n; } };
const maybe = async (n, a) => { const r = await p.ask(n, a); if (!r.ok) { console.log("  ?", n, one(r.text)); await p.unlock(mine); } return r; };
try {
  await mine(); await p.unlock(mine); const root = await p.must("list_project_items"), c = JSON.stringify(await p.must("get_bin_contents", { bin_id: root.find(x => x.name === "원본").nodeId, recursive: true, limit: 200 }));
  const src = {}; const w = o => { if (Array.isArray(o)) o.forEach(w); else if (o && typeof o === "object") { if (/IMG_(2911|0023)/.test(o.name ?? "")) src[o.name.slice(4, 8)] = o.nodeId; Object.values(o).forEach(w); } }; w(JSON.parse(c)); console.log(src);
  for (const q of made) {
    const name = q.name.normalize("NFC"), rows = later.filter(x => x.seq.normalize("NFC") === name); if (!rows.length) continue;
    await p.must("set_active_sequence", { sequence_id: q.id });
    for (const l of rows.filter(l => [710, 1589, 1829].includes(l.s) && l.clip === "2911")) {
      await p.must("set_item_in_out", { item_id: src[l.clip], in_seconds: l.i * FT, out_seconds: (l.i + l.e - l.s + 2) * FT }); await maybe("overwrite_clip", { item_id: src[l.clip], start_seconds: l.s * FT, track_index: 0, audio_track_index: l.a - 1 });
      const nx = rows.find(x => x.s === l.e); if (nx) { await p.must("set_item_in_out", { item_id: src[nx.clip], in_seconds: nx.i * FT, out_seconds: (nx.i + nx.e - nx.s) * FT }); await maybe("overwrite_clip", { item_id: src[nx.clip], start_seconds: nx.s * FT, track_index: 0, audio_track_index: nx.a - 1 }); }
    }
    const V = await clips("video"), A = await clips("audio");
    for (const l of rows) {
      const v = V.find(x => x.t === l.v && x.s === l.s), a = A.find(x => x.t === l.a && x.s === l.s); if (!v || !a) { console.log("missing", l, v, a); continue; }
      if (l.scale !== 100) await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Scale", value: l.scale });
      if (l.dx || l.dy) { if (l === rows[0]) console.log(one((await p.ask("get_effect_properties", { node_id: v.id, effect_name: "Motion" })).text)); await maybe("set_effect_property", { node_id: v.id, effect_name: "Motion", property_name: "Position", value: [(540 + l.dx) / 1080, (960 + l.dy) / 1920] }); }
      if (!l.von) await maybe("enable_disable_clip", { node_id: v.id, enabled: false }); if (!l.aon) await maybe("enable_disable_clip", { node_id: a.id, enabled: false });
    }
    if (name.startsWith("1단계")) await maybe("apply_effect", { node_id: V.find(x => x.name === "IMG_2944.MOV").id, effect_name: "Horizontal Flip" });
    for (const [T, L] of [["V", await clips("video")], ["A", await clips("audio")]]) { const r = L.filter(x => x.t === 1).sort((a, b) => a.s - b.s); console.log(name, T, "gaps:", r.slice(1).filter((x, i) => x.s !== r[i].e && T === "V").map(x => x.s).join(","), "off:", L.filter(x => x.on === false).length, "of", L.length); }
  }
  for (const k of Object.values(src)) await maybe("clear_item_in_out", { item_id: k });
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
