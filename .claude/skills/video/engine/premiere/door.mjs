// How an agent reaches Premiere: through the hub, which it starts when none runs. Claude Code's sandbox blocks the way, so this runs outside it.
//
//   const p = await enter();
//   await p.order("save", { project })            one order of orders.mjs; other agents may come between two of them
//   await p.hold(project); await p.must("create_bin", { name }); await p.give()      single tools in a row, with the door held
//   await p.only(project)                         the same for a project that was made while the door was held
//   p.close()
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { nfc, Stop } from "../base.mjs";
import { temporary, unlock } from "./client.mjs";

const HERE = import.meta.dirname, FOLDER = temporary();
export const SOCKET = path.join(FOLDER, "video-harness-hub.sock");
// A hub that was started before an update runs the old code. Both sides compare this.
export const CODE = crypto.createHash("sha1").update(["hub", "orders", "client", "door"].map(n => fs.readFileSync(path.join(HERE, `${n}.mjs`), "utf8")).join("\n")).digest("hex");

const sleep = ms => new Promise(r => setTimeout(r, ms));
const reach = () => new Promise(done => { const s = net.connect(SOCKET, () => done(s)); s.on("error", () => done(null)); });

function start() {
  const log = fs.openSync(path.join(FOLDER, "video-harness-hub.log"), "a");
  spawn(process.execPath, [path.join(HERE, "hub.mjs")], { detached: true, stdio: ["ignore", log, log] }).unref();
  fs.closeSync(log);
}

export async function enter() {
  for (let n = 0; n < 40; n++) {
    const socket = await reach();
    if (!socket) { if (n % 10 === 0) start(); await sleep(250); continue; }
    const agent = talk(socket);
    if (await agent.code === CODE) return agent;
    await agent.leave().catch(() => {}); // it ends when the orders it has are done
    agent.close();
    await sleep(500);
    n = Math.min(n, 5);
  }
  throw new Stop(`the hub to Premiere did not start; see ${path.join(FOLDER, "video-harness-hub.log")}`);
}

function talk(socket) {
  const waiting = new Map();
  let buffer = "", last = 0, greeted, project;
  const code = new Promise(r => { greeted = r; });
  socket.setEncoding("utf8");
  socket.on("data", d => {
    buffer += d;
    for (let i; (i = buffer.indexOf("\n")) >= 0;) {
      const { id, code, value, error } = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1);
      if (code) { greeted(code); continue; }
      const w = waiting.get(id);
      waiting.delete(id);
      if (error) w.reject(new Stop(error)); else w.resolve(value);
    }
  });
  socket.on("close", () => { greeted(null); for (const w of waiting.values()) w.reject(new Stop("the hub to Premiere ended. Is Premiere still open?")); waiting.clear(); });
  const send = message => new Promise((resolve, reject) => {
    if (socket.destroyed) return reject(new Stop("the hub to Premiere ended. Is Premiere still open?"));
    waiting.set(++last, { resolve, reject });
    socket.write(`${JSON.stringify({ id: last, ...message })}\n`);
  });

  const order = (name, values) => send({ what: "order", name, values });
  // While the door is held for a project, every tool looks first whether that project is in front, and does nothing when it is not.
  const ask = (name, values = {}, timeout) => send({ what: "ask", name, timeout, values: project && !/operation_recovery$/.test(name) ? { ...values, expected_project_path: project } : values });
  // Like ask, but stops the work when the tool reports a failure.
  const must = async (name, values, timeout) => {
    const r = await ask(name, values, timeout);
    if (!r.ok) throw new Stop(`${name} failed: ${r.text.replace(/\s+/g, " ").slice(0, 500)}`);
    return r.data ?? r.text;
  };
  // The connector compares paths letter by letter, so it gets the spelling that Premiere uses: Korean taken apart, links followed.
  const only = async path => {
    const real = f => { try { return nfc(fs.realpathSync(f)); } catch { return nfc(f); } };
    project = (await order("projects")).projects.find(f => real(f) === real(path));
    if (!project) throw new Stop(`not open in Premiere: ${path}`);
  };
  const give = () => { project = undefined; return send({ what: "give" }); };
  return { code, order, ask, must, unlock: review => unlock(ask, review), close: () => socket.end(), leave: () => send({ what: "leave" }),
    only, give,
    hold: async path => { await send({ what: "hold" }); if (path) try { await order("open", { project: path }); await only(path); } catch (e) { await give(); throw e; } } };
}
