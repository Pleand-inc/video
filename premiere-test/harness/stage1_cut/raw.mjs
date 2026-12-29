// The harness client, for the tools that its list does not hold yet. Used only for this job.
import fs from "node:fs"; const P = "/Users/pleand/coding/video/.claude/skills/video/engine/premiere/client.mjs";
import { connect } from "/Users/pleand/coding/video/premiere-test/harness/mcp.mjs"; import { execFileSync } from "node:child_process";
const OK = new Set([...fs.readFileSync(P, "utf8").match(/ALLOWED = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/"([a-z_]+)"/g)].map(m => m[1]).concat(["set_item_in_out", "clear_item_in_out", "import_mogrt", "apply_effect", "set_effect_property", "get_effect_properties", "list_clip_effects", "delete_sequence", "delete_project_item"]));
export async function raw() {
  const c = await connect({ PATH: "/opt/homebrew/bin:" + process.env.PATH, PREMIERE_TEMP_DIR: execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim() + "premiere-mcp-bridge" });
  const ask = async (n, a = {}, t = 60000) => { if (!OK.has(n)) throw new Error("not allowed: " + n); const r = await c.call(n, a, t); const text = (r.content ?? []).map(x => x.text ?? "").join("\n"); let data; try { data = JSON.parse(text); } catch { data = r.structuredContent; } return { ok: !r.isError, text, data }; };
  const must = async (n, a, t) => { const r = await ask(n, a, t); if (!r.ok) throw new Error(`${n} failed: ${r.text.replace(/\s+/g, " ").slice(0, 500)}`); return r.data ?? r.text; };
  const unlock = async review => { const s = await must("inspect_operation_recovery", { backend: "cep" }); if (!s.recoveryRequired) return false; await review(); await must("acknowledge_operation_recovery", { backend: "cep", expected_recovery_revision: s.recoveryRevision, expected_host_state_revision: s.hostStateRevision, reviewed: true }); return true; };
  return { ask, must, unlock, close: c.close };
}
