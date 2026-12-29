import { connect } from "/Users/pleand/coding/video/.claude/skills/video/engine/premiere/client.mjs"; import { PROJ, S, J, nf, one } from "./lib.mjs"; import fs from "node:fs";
const p = await connect(), file = J + "/2.프로젝트/[메타광고]생선_1.prproj", none = async () => { const n = await p.ask("get_project_info"); if (n.ok) throw new Error("still open: " + n.data.path); };
try {
  const n = await p.ask("get_project_info"); if (n.ok) { if (nf(n.data.path) !== PROJ) throw new Error("another project is open: " + n.data.path);
    await p.unlock(async () => {}); const c = await p.ask("close_project", { save_first: false }, 90000); console.log("close", c.ok, one(c.text)); }
  await none(); if (fs.statSync(S + "/cut_v1/[메타광고]생선_1.prproj").size < 1e5) throw new Error("no copy of the first version");
  fs.copyFileSync(S + "/before_cut/[메타광고]생선_1.prproj", file); console.log("project as set up is back", fs.statSync(file).size);
  await p.unlock(none); const o = await p.ask("open_project", { path: file }, 180000); console.log("open", o.ok, one(o.text));
  const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || nf(n.data.path) !== PROJ || n.data.numSequences !== 11) throw new Error("project " + one(n.text)); }; await mine(); await p.unlock(mine); console.log("ready");
} catch (e) { console.log("STOP", e.message); process.exitCode = 1; } finally { p.close(); }
