import { open, S, FT, one } from "./lib.mjs"; import fs from "node:fs";
const { p, mine, tracks, go } = await open();
try {
  fs.rmSync(S + "/s2/ed", { recursive: true, force: true }); fs.mkdirSync(S + "/s2/ed"); const shot = async (t, n) => { const r = await p.ask("export_frame", { output_path: `${S}/s2/ed/${n}.png`, time_seconds: t * FT }, 90000); if (!r.ok) console.log(n, one(r.text)); };
  await go("07.쇼츠폼"); await shot(300, "guide"); await go("2단계 페인_1"); const V = (await tracks("video"))[0]; let n = 0; for (const c of V) { await shot(c.s, String(n++).padStart(2, "0")); await shot(c.e - 1, String(n++).padStart(2, "0")); } await shot(1100, "name"); await shot(400 + 260, "long"); await p.unlock(mine);
  const i = await p.must("get_project_info"); console.log(i.activeSequence?.name, i.path.slice(-30));
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
