// One long-lived connection. Runs jobs/<n>.mjs (export default async ctx => ...) in order, writes jobs/<n>.log then "JOB END".
import { suite } from "/Users/pleand/coding/video/premiere-test/harness/suite.mjs"; import { helpers } from "/Users/pleand/coding/video/premiere-test/harness/lib.mjs"; import fs from "node:fs"; import { pathToFileURL } from "node:url";
const J = "/private/tmp/claude-501/s/131786268814/scratchpad/jobs/"; const s = await suite("RB_driver"); const R = "/Users/pleand/coding/video/premiere-test/rebuild/"; console.log("DRIVER READY"); let idle = Date.now();
while (Date.now() - idle < 45 * 60000) { const f = fs.readdirSync(J).filter(x => x.endsWith(".mjs") && !fs.existsSync(J + x.replace(".mjs", ".log"))).sort()[0];
  if (!f) { if (fs.existsSync(J + "STOP")) break; await new Promise(r => setTimeout(r, 400)); continue; }
  const L = J + f.replace(".mjs", ".log"); fs.writeFileSync(L, ""); const t0 = Date.now(); const log = (...a) => fs.appendFileSync(L, a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" ") + "\n");
  const call = async (n, a = {}, t = 150000) => { const b = Date.now(); let r = await s.raw(n, a, t); const x = r.x.replace(/\s+/g, " "); if (!r.ok && /RECOVERY/i.test(x)) { log("(lock) clearing", await s.unlock()); r = await s.raw(n, a, t); } r.s = r.x.replace(/\s+/g, " "); r.ms = Date.now() - b; return r; };
  const show = async (label, n, a, k = 160, t) => { const r = await call(n, a, t); log(r.ok ? "ok  " : "FAIL", label, r.ms + "ms", r.s.slice(0, r.ok ? k : 500)); return r; };
  try { await (await import(pathToFileURL(J + f).href)).default({ raw: s.raw, call, show, log, unlock: s.unlock, R, fs, ...helpers((n, a, t) => call(n, a, 150000)) }); } catch (e) { log("ERROR", e.stack.slice(0, 600)); } log("JOB END", (Date.now() - t0) + "ms"); idle = Date.now(); }
s.c.close(); console.log("DRIVER STOPPED"); process.exit(0);
