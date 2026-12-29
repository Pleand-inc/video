import { open, S, FT, one } from "./lib.mjs"; import fs from "node:fs";
// name of the sequence, step in frames, folder
const { p, tracks, go, show } = await open(); const [name, step, dir] = process.argv.slice(2);
try {
  await go(name); const V = await tracks("video"), A = await tracks("audio"), end = Math.max(...V[0].map(c => c.e)); show(V, "V"); show(A, "A"); console.log("end", end);
  fs.rmSync(`${S}/s2/${dir}`, { recursive: true, force: true }); fs.mkdirSync(`${S}/s2/${dir}`); let n = 0;
  for (let t = 0; t < end; t += +step) { const r = await p.ask("export_frame", { output_path: `${S}/s2/${dir}/${String(n++).padStart(3, "0")}.png`, time_seconds: t * FT }, 90000); if (!r.ok) console.log(t, one(r.text)); }
  console.log(n, "frames");
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
