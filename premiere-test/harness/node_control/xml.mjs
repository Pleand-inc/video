import fs from "node:fs"; import zlib from "node:zlib"; import crypto from "node:crypto"; import { SaxesParser } from "saxes";
export function parse(text) { const root = { kids: [] }, stack = [root]; const p = new SaxesParser({ position: false });
  p.on("error", e => { throw e; }); p.on("opentag", n => { const e = { tag: n.name, at: n.attributes, text: "", kids: [] }; stack.at(-1).kids.push(e); stack.push(e); }); p.on("closetag", () => stack.pop());
  p.on("text", t => { const e = stack.at(-1); if (e.tag && !e.kids.length) e.text += t; }); p.on("cdata", t => { const e = stack.at(-1); if (e.tag && !e.kids.length) e.text += t; }); p.write(text).close(); return root.kids[0]; }
if (process.argv[1]?.endsWith("xml.mjs")) for (const f of process.argv.slice(2)) { const t = performance.now(), r = parse(zlib.gunzipSync(fs.readFileSync(f)).toString("utf8")), ms = performance.now() - t; const h = crypto.createHash("sha256"); let n = 0;
  const go = (e, d) => { n++; h.update(`${d}|${e.tag}|${Object.keys(e.at).sort().map(k => k + "=" + e.at[k]).join(";")}|${e.text}\n`); for (const k of e.kids) go(k, d + 1); }; go(r, 0); console.log(h.digest("hex").slice(0, 24), n, Math.round(ms)); }
