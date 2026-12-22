// Minimal stdio MCP client for driving the premiere-pro-mcp server directly.
import { spawn } from "node:child_process";
export async function connect(env = {}) {
  const p = spawn("premiere-pro-mcp", [], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  let buf = "", id = 0; const wait = new Map(); let err = "";
  p.stderr.on("data", d => { err += d; });
  p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; try { const m = JSON.parse(l); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } } catch {} } });
  const rpc = (method, params = {}, timeout = 120000) => new Promise((res, rej) => { const n = ++id; const t = setTimeout(() => { wait.delete(n); rej(new Error("client timeout " + timeout)); }, timeout); wait.set(n, m => { clearTimeout(t); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); });
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "local-test", version: "1" } }, 150000);
  p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const listTools = async () => { let out = [], cursor; do { const r = await rpc("tools/list", cursor ? { cursor } : {}); out.push(...r.tools); cursor = r.nextCursor; } while (cursor); return out; };
  const call = (name, args = {}, timeout) => rpc("tools/call", { name, arguments: args }, timeout);
  return { init, rpc, listTools, call, close: () => p.kill(), stderr: () => err };
}
