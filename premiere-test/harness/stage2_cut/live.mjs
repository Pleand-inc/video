import { open, S, one } from "./lib.mjs"; import fs from "node:fs";
const { p, tracks, go } = await open(); const out = {};
try { const i = await p.must("get_project_info"); console.log("active", i.activeSequence?.name, JSON.stringify(i).match(/"(isDirty|dirty|hasUnsaved[^"]*|modified)":[^,}]*/gi));
  for (const s of await p.must("list_sequences")) { await go(s.name.normalize("NFC")); out[s.name.normalize("NFC")] = { v: await tracks("video"), a: await tracks("audio") }; }
  await go(i.activeSequence.name.normalize("NFC")); fs.writeFileSync(S + "/s2/live.json", JSON.stringify(out)); for (const [n, t] of Object.entries(out)) console.log(n, "V", t.v.map(x => x.length).join(","), "A", t.a.map(x => x.length).join(","));
} catch (e) { console.log("STOP", e.message); } finally { p.close(); }
