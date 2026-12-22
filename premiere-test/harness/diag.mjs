import { spawn } from "node:child_process";
const t0 = Date.now(), log = (k, d) => console.log(((Date.now() - t0) / 1000).toFixed(1) + "s", k, String(d).slice(0, 700));
const p = spawn("premiere-pro-mcp", [], { stdio: ["pipe", "pipe", "pipe"] });
p.stdout.on("data", d => log("OUT", d)); p.stderr.on("data", d => log("ERR", d)); p.on("exit", (c, s) => log("EXIT", c + " " + s));
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "diag", version: "1" } } }) + "\n");
setTimeout(() => { p.kill(); process.exit(0); }, 20000);
