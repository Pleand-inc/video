import { connect } from "./mcp.mjs";
const c = await connect();
const show = async (n, a = {}) => { const s = Date.now(); try { const r = await c.call(n, a, 45000); const x = r.content?.map(y => y.text ?? `[${y.type}]`).join("\n") ?? ""; console.log(`\n### ${n} ${r.isError ? "ERROR" : "ok"} ${Date.now() - s}ms\n` + x.slice(0, 1300)); return !r.isError; } catch (e) { console.log(`\n### ${n} THROW ${e.message.slice(0, 300)}`); return false; } };
const ok = await show("verify_premiere_connection");
if (ok) { await show("get_version_info"); await show("get_project_info"); await show("list_sequences"); }
await show("inspect_operation_recovery", { backend: "cep" }); await show("get_bridge_telemetry");
c.close();
