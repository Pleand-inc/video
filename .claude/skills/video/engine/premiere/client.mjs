// The connection to Premiere. Only hub.mjs opens it; everything else goes through door.mjs. A tool that is not on the list is refused here.
import { execFileSync, spawn } from "node:child_process";
import { damaged, find, places, ROOT } from "../tools.mjs";

// Tools that were tried on this version of Premiere and read back. Add one only after a test.
const ALLOWED = new Set([
  "get_project_info", "create_project", "open_project", "save_project", "close_project",
  "list_sequences", "list_project_items", "get_bin_contents", "get_full_sequence_info",
  "create_bin", "import_media", "import_fcp_xml", "import_sequences", "move_items_to_bin",
  "duplicate_sequence", "rename_project_item", "set_active_sequence", "set_sequence_display_format",
  "overwrite_clip", "enable_disable_clip", "export_frame",
  "set_item_in_out", "clear_item_in_out", "import_mogrt", "apply_effect", "get_effect_properties", "set_effect_property", "add_tracks",
  "inspect_operation_recovery", "acknowledge_operation_recovery",
]);

// Starting the connection took up to 39 seconds in the capability test.
const START_TIMEOUT = 150_000;
const CALL_TIMEOUT = 60_000;

// The user's own temporary folder. The panel inside Premiere looks for messages there, not in a changed TMPDIR.
export const temporary = () => execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim();

export async function connect(ended = () => {}) {
  const program = find("premiere-pro-mcp");
  if (!program) throw new Error(`premiere-pro-mcp is missing. The user installs it with: npm ci, in ${ROOT}`);
  // The connector looks for ffprobe on PATH. unsafe-script lets script() below run the orders of orders.mjs, and nothing else does.
  const env = { ...process.env, PATH: places().join(":"), PREMIERE_TEMP_DIR: `${temporary()}premiere-mcp-bridge`, PREMIERE_MCP_CAPABILITIES: "inspect,edit,export,filesystem,unsafe-script" };
  const server = spawn(process.execPath, [program], { env, stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  let buffer = "", last = 0, errors = "";
  server.stdout.setEncoding("utf8");
  server.stderr.on("data", d => { errors = (errors + d).slice(-4000); });
  server.on("exit", code => {
    for (const w of waiting.values()) w.reject(new Error(`the connection ended (${code}): ${errors.slice(-400)}`));
    ended();
  });
  server.stdout.on("data", d => {
    buffer += d;
    for (let i; (i = buffer.indexOf("\n")) >= 0;) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      let message; try { message = JSON.parse(line); } catch { continue; }
      const w = waiting.get(message.id);
      if (w) { waiting.delete(message.id); message.error ? w.reject(new Error(JSON.stringify(message.error))) : w.resolve(message.result); }
    }
  });
  const request = (method, params, timeout) => new Promise((resolve, reject) => {
    const id = ++last;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${params?.name ?? method}: no answer in ${timeout / 1000} s`)); }, timeout);
    const end = f => v => { clearTimeout(timer); f(v); };
    waiting.set(id, { resolve: end(resolve), reject: end(reject) });
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  await request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "video-harness", version: "1" } }, START_TIMEOUT);
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  const call = async (name, args, timeout) => {
    const r = await request("tools/call", { name, arguments: args }, timeout);
    const text = (r.content ?? []).map(c => c.text ?? `[${c.type}]`).join("\n");
    let data; try { data = JSON.parse(text); } catch { data = r.structuredContent; }
    return { ok: !r.isError, text, data };
  };
  // Returns { ok, text, data }. "ok" is only what the tool claims; the caller reads the project back.
  const ask = async (name, args = {}, timeout = CALL_TIMEOUT) => {
    if (!ALLOWED.has(name)) throw new Error(`${name} is not on the list of allowed Premiere tools`);
    // This one reports success and the caption disappears.
    if (name === "set_effect_property" && /source text/i.test(args.property_name ?? "")) throw new Error("Source Text is not changed in place; make a new caption");
    const bad = name === "import_media" ? await damaged(args.file_paths ?? []) : [];
    if (bad.length) return { ok: false, text: `nothing was imported, for these files are damaged: ${bad.join(", ")}` };
    return call(name, args, timeout);
  };
  const script = (code, timeout = 170_000) => call("execute_extendscript", { code, timeout_ms: timeout }, timeout + 20_000);
  return { ask, script, close: () => server.kill() };
}

// After an uncertain edit the connector refuses further edits until someone has looked at the project.
// "review" does that: it reads the project and throws when the edit did not end as intended.
export async function unlock(ask, review) {
  const { data: state } = await ask("inspect_operation_recovery", { backend: "cep" });
  if (!state?.recoveryRequired) return false;
  await review();
  const done = await ask("acknowledge_operation_recovery", { backend: "cep", expected_recovery_revision: state.recoveryRevision,
    expected_host_state_revision: state.hostStateRevision, reviewed: true });
  if (!done.ok) throw new Error(`Premiere's lock after an uncertain edit was not opened: ${done.text.slice(0, 300)}`);
  return true;
}
