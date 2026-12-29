import { connect } from "/Users/pleand/coding/video/.claude/skills/video/engine/premiere/client.mjs";
import fs from "node:fs";
const S = "/private/tmp/claude-501/s/330925258719/scratchpad", FT = 1001 / 60000, want = JSON.parse(fs.readFileSync(S + "/expect.json")), made = JSON.parse(fs.readFileSync(S + "/made.json"));
const p = await connect(); fs.rmSync(S + "/pf", { recursive: true, force: true }); fs.mkdirSync(S + "/pf");
const sec = v => typeof v === "object" && v ? +(v.seconds ?? v.value) : +v;
const shots = { "1단계 콜아웃_1": [60, 160, 225, 337, 480, 600, 660, 800, 900, 1080], "04.인서트": [200, 1300], "05.인트로": [800, 1900], "02.[메타광고]생선_1": [300, 6000] };
try {
  let k = 0;
  for (const q of made) {
    await p.must("set_active_sequence", { sequence_id: q.id }); await p.must("set_sequence_display_format", { video_display_format: 107 });
    const got = [], aud = [];
    for (const type of ["video", "audio"]) for (let off = 0; ;) {
      const r = await p.must("get_full_sequence_info", { clip_limit: 50, clip_offset: off, track_type: type });
      if (!fs.existsSync(S + "/sample.json")) fs.writeFileSync(S + "/sample.json", JSON.stringify(r[type + "Tracks"]?.[0]?.clips?.[0], null, 1));
      (r[type + "Tracks"] ?? []).forEach((t, i) => (t.clips ?? []).forEach(c => (type === "video" ? got : aud).push([c.name, (t.index ?? i) + 1, Math.round(sec(c.startSeconds ?? c.start) / FT), Math.round(sec(c.endSeconds ?? c.end) / FT), Math.round(sec(c.inPointSeconds ?? c.inPoint) / FT)])));
      const nx = r.pagination?.nextOffset; if (nx == null || nx <= off) break; off = nx;
    }
    const w = want[q.name.normalize("NFC")] ?? want[q.name]; const s = (a, b) => a[1] - b[1] || a[2] - b[2]; got.sort(s); w.sort(s); let bad = 0, inbad = 0;
    w.forEach((x, i) => { const g = got[i]; if (!g || g[0] !== x[0] || g[1] !== x[1] || g[2] !== x[2] || g[3] !== x[3]) { if (bad++ < 3) console.log("  DIFF", x, g); } else if (Math.abs(g[4] - x[4]) > 2) { if (inbad++ < 3) console.log("  IN", x, g); } });
    console.log(q.name, "video", got.length, "of", w.length, "audio", aud.length, "bad", bad, "in-bad", inbad);
    for (const f of shots[q.name.normalize("NFC")] ?? []) { const e = await p.ask("export_frame", { output_path: `${S}/pf/${String(k++).padStart(2, "0")}.png`, time_seconds: f * FT }); if (!e.ok) console.log("frame", f, e.text.slice(0, 200)); }
  }
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
