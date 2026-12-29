import { openOurs, S, FT } from "./lib.mjs"; import { raw } from "./raw.mjs"; import fs from "node:fs";
const p = await raw();
try {
  await openOurs(p); const before = await p.must("list_sequences"); fs.writeFileSync(S + "/before.json", JSON.stringify(before));
  await p.must("import_fcp_xml", { path: S + "/all3.xml", mode: "into_open_project", target_bin: "프로젝트" }, 170000);
  const made = (await p.must("list_sequences")).filter(s => !before.some(b => b.id === s.id)); fs.writeFileSync(S + "/made.json", JSON.stringify(made)); console.log(made.length, "new sequences");
  const root = await p.must("list_project_items"), id = n => root.find(x => x.name.normalize("NFC") === n).nodeId;
  const inBin = async n => { const out = []; const w = o => { if (Array.isArray(o)) o.forEach(w); else if (o && typeof o === "object") { if (o.name && o.nodeId) out.push(o); Object.values(o).forEach(v => typeof v === "object" && w(v)); } }; w(await p.must("get_bin_contents", { bin_id: id(n), recursive: true, limit: 200 })); return out; };
  const inP = await inBin("프로젝트"), wav = inP.filter(x => /\.wav$/.test(x.name)), voice = wav.filter(x => x.name.normalize("NFC").includes("임시음성")), fx = wav.filter(x => !voice.includes(x));
  await p.must("move_items_to_bin", { item_ids: voice.map(x => x.nodeId), target_bin: id("기타") }); await p.must("move_items_to_bin", { item_ids: fx.map(x => x.nodeId), target_bin: id("효과음") });
  console.log("moved", voice.length, fx.length, "video copies:", inP.filter(x => /\.mov$/i.test(x.name)).length);
  const src = await inBin("원본"), later = JSON.parse(fs.readFileSync(S + "/all3.xml.later.json"));
  for (const q of made) {
    await p.must("set_active_sequence", { sequence_id: q.id }); await p.must("set_sequence_display_format", { video_display_format: 107 });
    for (const l of later.filter(x => x.seq.normalize("NFC") === q.name.normalize("NFC"))) {
      const it = src.find(x => x.name.startsWith("IMG_" + l.clip)).nodeId;
      await p.must("set_item_in_out", { item_id: it, in_seconds: l.i * FT, out_seconds: (l.i + l.e - l.s) * FT });
      const r = await p.ask("overwrite_clip", { item_id: it, start_seconds: l.s * FT, track_index: l.v - 1, audio_track_index: l.a - 1 }); console.log(l.clip, l.s, l.e, r.ok, r.ok ? "" : r.text.replace(/\s+/g, " ").slice(0, 400));
      if (!r.ok) throw new Error("placement");
    }
  }
  for (const c of ["2911", "0023"]) await p.must("clear_item_in_out", { item_id: src.find(x => x.name.startsWith("IMG_" + c)).nodeId });
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
