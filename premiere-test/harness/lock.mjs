import { connect } from "./mcp.mjs"; const c = await connect();
const p = async (n, a) => { const r = await c.call(n, a, 45000).catch(e => ({ content: [{ text: "THROW " + e.message }] })); console.log("##", n, r.isError ? "ERR" : "ok", r.content.map(x => x.text).join("").slice(0, 1200), "\n"); return r; };
const r = await p("inspect_operation_recovery", { backend: "cep" }); let j; try { j = JSON.parse(r.content[0].text); } catch {}
if (j?.recoveryRequired) await p("acknowledge_operation_recovery", { backend: "cep", expected_recovery_revision: j.recoveryRevision, expected_host_state_revision: j.hostStateRevision, reviewed: true });
await p("create_bin", { name: "01.원본" }); c.close();
