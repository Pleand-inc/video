import { openOurs, S, FT, PROJ } from "./lib.mjs"; import { raw } from "./raw.mjs"; import fs from "node:fs";
const p = await raw(), one = t => t.replace(/\s+/g, " ").slice(0, 300), nf = s => s.normalize("NFC"), made = JSON.parse(fs.readFileSync(S + "/made.json")), before = JSON.parse(fs.readFileSync(S + "/before.json"));
const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || nf(n.data.path) !== PROJ) throw new Error("project " + n.text.slice(0, 200)); };
const maybe = async (n, a) => { const r = await p.ask(n, a); if (!r.ok) { console.log("  ?", n, one(r.text)); await p.unlock(mine); } return r; };
const all = async id => { await p.must("set_active_sequence", { sequence_id: id }); const o = []; for (const type of ["video", "audio"]) for (let off = 0; ;) { const r = await p.must("get_full_sequence_info", { clip_limit: 50, clip_offset: off, track_type: type }); r[type + "Tracks"].forEach((t, i) => t.clips.forEach(c => o.push([type, i, c.name, c.startSeconds, c.endSeconds, c.inPointSeconds, c.enabled, (c.effects ?? []).join()].join("|")))); const n = r.pagination?.nextOffset; if (n == null || n <= off) break; off = n; } return o; };
try {
  await openOurs(p, 16); const q = made.find(x => nf(x.name).startsWith("1단계")); await p.must("set_active_sequence", { sequence_id: q.id });
  await maybe("import_mogrt", { mogrt_path: S + "/mg/label.mogrt", track_index: 3, start_seconds: 1043 * FT, duration_seconds: 52 * FT });
  const v = (await p.must("get_full_sequence_info", { clip_limit: 50, track_type: "video" })).videoTracks; console.log("V3", v[2].clips.length, "V4", v[3].clips.map(c => `${Math.round(c.startSeconds / FT)}-${Math.round(c.endSeconds / FT)}`).join());
  for (const c of v[2].clips) await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Position", value: [0.5, 0.672] });
  for (const c of v[3].clips) { await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Scale", value: 68 }); await maybe("set_effect_property", { node_id: c.nodeId, effect_name: "Motion", property_name: "Position", value: [0.5, 0.715] }); }
  // Delete only what setup made and nobody has filled or changed.
  const names = new Set(made.map(x => nf(x.name))), now = await p.must("list_sequences"), src = before.find(x => nf(x.name) === "01.원본"), a = await all(src.id);
  for (const o of before.filter(x => names.has(nf(x.name)))) {
    const c = await all(o.id), copy = nf(o.name).startsWith("02."); if (copy ? c.join("\n") !== a.join("\n") : c.length) throw new Error(`${o.name} was changed by someone and is kept`);
    if (!now.find(x => x.id === o.id)) throw new Error("not found " + o.name);
    await p.must("set_active_sequence", { sequence_id: q.id }); const r = await maybe("delete_sequence", { sequence_id: o.id }); console.log("replaced", o.name, copy ? "(copy of 01)" : "(empty)", r.ok);
  }
  const root = await p.must("list_project_items"); const tree = await p.must("get_bin_contents", { bin_id: root.find(x => nf(x.name) === "프로젝트").nodeId, recursive: true, limit: 200 }); const find = (o, n) => { if (Array.isArray(o)) { for (const x of o) { const r = find(x, n); if (r) return r; } } else if (o && typeof o === "object") { if (nf(o.name ?? "") === n && o.nodeId) return o.nodeId; return find(Object.values(o).filter(x => typeof x === "object"), n); } };
  await maybe("move_items_to_bin", { item_ids: [q.id], target_bin: find(tree, "장면 정리") });
  console.log((await p.must("list_sequences")).map(s => s.name + " " + (+s.end).toFixed(1)).join(" / "));
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
