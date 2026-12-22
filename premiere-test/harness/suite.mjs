// Shared runner: calls a tool, optionally checks the real result, records everything.
import { connect } from "./mcp.mjs"; import fs from "node:fs";
export const ROOT = "/Users/pleand/coding/video/premiere-test/";
export const FISH = ROOT + "project/하네스_사본/26.12.18_[메타광고]생선/";
export async function suite(name) {
  const c = await connect({ PATH: "/opt/homebrew/bin:" + process.env.PATH }); const rec = [];
  const raw = async (n, a = {}, t = 60000) => { try { const r = await c.call(n, a, t); const x = (r.content ?? []).map(y => y.text ?? `[${y.type}]`).join("\n"); let j; try { j = JSON.parse(x); } catch { j = r.structuredContent; } return { ok: !r.isError, x, j }; } catch (e) { return { ok: false, x: "THROW " + e.message }; } };
  const T = async (label, n, a = {}, check, t) => { const s = Date.now(); const r = await raw(n, a, t); let v = "", pass = r.ok; if (r.ok && check) { try { const k = await check(r); pass = k === true || k?.pass === true; v = typeof k === "object" ? k.note ?? "" : k === true ? "" : String(k); } catch (e) { pass = false; v = "check error: " + e.message; } }
    const status = !r.ok ? "FAIL" : pass ? "PASS" : "MISMATCH"; rec.push({ label, tool: n, args: a, status, checked: !!check, ms: Date.now() - s, note: v, response: r.x.slice(0, 6000) });
    console.log(`${status.padEnd(8)} ${label} [${n}] ${Date.now() - s}ms ${v ? "=> " + v : ""}${status !== "PASS" ? "\n         " + r.x.replace(/\s+/g, " ").slice(0, 380) : ""}`); if (!r.ok && /RECOVERY|uncertain|did not/i.test(r.x)) { rec.at(-1).lockedAfter = await unlock(); } return r; };
  // Clears the server's safety lock the documented way: read state, then acknowledge that exact revision.
  const unlock = async () => { const i = (await raw("inspect_operation_recovery", { backend: "cep" })).j; if (!i?.recoveryRequired) return null; const a = await raw("acknowledge_operation_recovery", { backend: "cep", expected_recovery_revision: i.recoveryRevision, expected_host_state_revision: i.hostStateRevision, reviewed: true }); console.log("   (lock) " + (a.ok ? "cleared" : "NOT cleared " + a.x.slice(0, 300))); return a.ok; };
  const seq = async () => (await raw("get_full_sequence_info", { clip_limit: 200 })).j;
  const done = () => { fs.writeFileSync(`${ROOT}results/${name}.json`, JSON.stringify(rec, null, 1)); const k = {}; rec.forEach(r => k[r.status] = (k[r.status] ?? 0) + 1); console.log("SUMMARY", name, JSON.stringify(k)); c.close(); };
  return { c, raw, unlock, T, seq, done, rec };
}
