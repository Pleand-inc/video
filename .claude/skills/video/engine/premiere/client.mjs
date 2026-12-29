// The only way the harness talks to Premiere. A tool that is not on the list is refused here.
import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";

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

// The panel inside Premiere looks for messages in the user's own temporary folder, not in a changed TMPDIR.
const bridgeFolder = () => execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim() + "premiere-mcp-bridge";

export async function connect() {
  const env = { ...process.env, PATH: `/opt/homebrew/bin:${process.env.PATH}`, PREMIERE_TEMP_DIR: bridgeFolder() };
  const server = spawn("premiere-pro-mcp", [], { env, stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  let buffer = "", last = 0, errors = "";
  server.stderr.on("data", d => { errors = (errors + d).slice(-4000); });
  server.on("exit", code => { for (const w of waiting.values()) w.reject(new Error(`the connection ended (${code}): ${errors.slice(-400)}`)); });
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

  // Returns { ok, text, data }. "ok" is only what the tool claims; the caller reads the project back.
  const ask = async (name, args = {}, timeout = CALL_TIMEOUT) => {
    if (!ALLOWED.has(name)) throw new Error(`${name} is not on the list of allowed Premiere tools`);
    // This one reports success and the caption disappears.
    if (name === "set_effect_property" && /source text/i.test(args.property_name ?? "")) throw new Error("Source Text is not changed in place; make a new caption");
    const r = await request("tools/call", { name, arguments: args }, timeout);
    const text = (r.content ?? []).map(c => c.text ?? `[${c.type}]`).join("\n");
    let data; try { data = JSON.parse(text); } catch { data = r.structuredContent; }
    return { ok: !r.isError, text, data };
  };
  // Like ask, but stops the work when the tool reports a failure.
  const must = async (name, args, timeout) => {
    const r = await ask(name, args, timeout);
    if (!r.ok) throw new Error(`${name} failed: ${r.text.replace(/\s+/g, " ").slice(0, 500)}`);
    return r.data ?? r.text;
  };
  // After an uncertain edit the server refuses further edits until someone has looked at the project.
  // "review" does that: it reads the project and throws when the edit did not end as intended.
  const unlock = async review => {
    const state = await must("inspect_operation_recovery", { backend: "cep" });
    if (!state.recoveryRequired) return false;
    await review();
    await must("acknowledge_operation_recovery", { backend: "cep", expected_recovery_revision: state.recoveryRevision,
      expected_host_state_revision: state.hostStateRevision, reviewed: true });
    return true;
  };
  return { ask, must, unlock, close: () => server.kill() };
}
