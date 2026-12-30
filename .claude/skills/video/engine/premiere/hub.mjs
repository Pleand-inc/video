#!/usr/bin/env node
/* The one door to Premiere, for every agent on this Mac. door.mjs starts it when it is needed, and it ends by itself.

Premiere does one thing at a time, and two edits at once closed it in the tests. So the hub holds the only connection and sends one order after the other,
in the order in which they came. An agent sends an order of orders.mjs, or holds the door for a row of single tools that belong together.
Its log is video-harness-hub.log in the user's temporary folder. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import { connect, unlock } from "./client.mjs";
import { CODE, SOCKET } from "./door.mjs";
import { ORDERS } from "./orders.mjs";

const REST = 10 * 60_000;      // without any agent the hub ends after this
const HOLD = 5 * 60_000;       // an agent that holds the door and asks nothing for this long loses it
const PATIENCE = 2 * 60_000;   // how long Premiere may take to answer again after a failure
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = text => console.log(`${new Date().toISOString()} ${text}`);
const agents = new Set(), queue = [];
let premiere, link, busy = false, holder = null, leaving = false, rest;

const connected = () => premiere ??= connect(() => { log("the connector ended"); process.exit(1); }).then(p => link = p, e => { premiere = undefined; throw e; });

// After a failure nobody knows how far the order came. Wait until Premiere answers again, then open the connector's lock for the next agent.
// The one whose order failed is told so, and compares the saved project with its plan before it goes on.
async function calm() {
  const { ask } = await connected();
  for (const end = Date.now() + PATIENCE; Date.now() < end; await sleep(1000)) {
    running();
    const now = await ask("get_project_info", {}, 30_000).catch(e => ({ ok: false, text: e.message }));
    if (now.ok || /NO_PROJECT_OPEN/.test(now.text)) return unlock(ask, () => {});
  }
  looked = undefined;
  throw new Error("Premiere is open and does not answer. It may show a window that waits for a click: ask the user to look, then run this again");
}

// Without Premiere the connector would wait for minutes.
function running() { if (spawnSync("/usr/bin/pgrep", ["-f", "/Contents/MacOS/Adobe Premiere Pro"]).status === 1) throw new Error("Premiere is not open. The user opens it"); }

// A hub that was stopped in the middle of an order leaves the lock closed, so this one looks before its first order.
let looked;
const ready = async () => { running(); return looked ??= calm().catch(e => { looked = undefined; throw e; }); };

const written = (file, since) => { try { return fs.statSync(file).mtimeMs >= since - 1000; } catch { return false; } };

async function order(name, values) {
  if (!Object.hasOwn(ORDERS, name)) throw new Error(`no order ${name}. There are: ${Object.keys(ORDERS).join(", ")}`);
  await ready();
  const begun = Date.now(), { script } = await connected();
  let r;
  try { r = await script(ORDERS[name](values)); } catch (e) { await calm(); throw e; }
  // The connector refused before it did anything.
  if (!r.ok && /HOST_RECOVERY_REQUIRED/.test(r.text)) { await calm(); r = await script(ORDERS[name](values)); }
  if (!r.ok) { await calm(); throw new Error(r.text.replace(/\s+/g, " ").replace(/^(Error: )+/, "").slice(0, 400)); }
  if (name === "save") {
    for (let n = 0; n < 100 && !written(values.project, begun); n++) await sleep(100);
    if (!written(values.project, begun)) throw new Error("Premiere reported that it saved, and the file did not change");
  }
  return r.data;
}

async function next() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift();
    if (job.agent.destroyed) continue;
    const begun = Date.now();
    await job.run().then(job.done, job.fail);
    log(`${job.agent.number} ${job.what} ${Date.now() - begun} ms, ${queue.length} waiting`);
  }
  busy = false;
  if (leaving) process.exit(0);
}

const wait = (agent, what, run) => new Promise((done, fail) => { queue.push({ agent, what, run, done, fail }); next(); });

// The door is held until the agent gives it back, falls silent or ends.
function hold(agent) {
  return new Promise((taken, fail) => {
    wait(agent, "held the door for", () => new Promise(back => {
      let timer;
      agent.awake = () => { clearTimeout(timer); timer = setTimeout(() => { log(`${agent.number} fell silent`); agent.back(); }, HOLD); };
      agent.back = async () => {
        clearTimeout(timer);
        holder = null;
        agent.back = agent.awake = undefined;
        await agent.asked?.catch(() => {});  // a tool may still run when its agent has ended
        if (agent.failed) await calm().catch(e => log(e.message));
        agent.asked = agent.failed = undefined;
        back();
      };
      holder = agent;
      agent.awake();
      ready().then(() => taken({}), e => { fail(e); agent.back(); });
    })).catch(fail);
  });
}

async function answer(agent, { what, name, values, timeout }) {
  // The one that holds the door does not wait for itself.
  if (what === "order" && holder === agent) { agent.awake(); return agent.asked = order(name, values ?? {}); }
  if (what === "order") return wait(agent, name, () => order(name, values ?? {}));
  if (what === "hold") return hold(agent);
  if (what === "ask" || what === "give") {
    if (holder !== agent) throw new Error("this agent does not hold the door");
    if (what === "give") { agent.back(); return {}; }
    agent.awake();
    const asked = connected().then(p => p.ask(name, values, timeout));
    agent.asked = asked.then(r => { agent.failed ||= !r.ok; }, () => { agent.failed = true; });
    return asked;
  }
  if (what === "leave") { leaving = true; if (!busy) setTimeout(() => process.exit(0), 50); return {}; }
  throw new Error(`the hub does not know ${what}`);
}

let number = 0;
const server = net.createServer(agent => {
  agents.add(agent);
  agent.number = ++number;
  clearTimeout(rest);
  agent.setEncoding("utf8");
  agent.write(`${JSON.stringify({ code: CODE })}\n`);
  let buffer = "";
  agent.on("data", d => {
    buffer += d;
    for (let i; (i = buffer.indexOf("\n")) >= 0;) {
      const message = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1);
      const reply = r => { if (!agent.destroyed) agent.write(`${JSON.stringify({ id: message.id, ...r })}\n`); };
      answer(agent, message).then(value => reply({ value }), e => reply({ error: e.message }));
    }
  });
  agent.on("error", () => {});
  agent.on("close", () => { agents.delete(agent); agent.back?.(); if (!agents.size) rest = setTimeout(() => process.exit(0), REST); });
});

// The place of the socket is the lock: a second hub ends here. A socket that nobody answers was left behind by a hub that was stopped.
server.on("error", e => {
  if (e.code !== "EADDRINUSE") throw e;
  const other = net.connect(SOCKET, () => process.exit(0));
  other.on("error", () => { fs.rmSync(SOCKET, { force: true }); server.listen(SOCKET); });
});
server.on("listening", () => {
  fs.chmodSync(SOCKET, 0o600);
  const mine = fs.statSync(SOCKET).ino;
  // When two hubs cleared the same old socket, only the later one can be reached.
  setInterval(() => { if (!fs.existsSync(SOCKET) || fs.statSync(SOCKET).ino !== mine) { leaving = true; if (!busy) process.exit(0); } }, 2000).unref();
  rest = setTimeout(() => process.exit(0), REST);
  log("ready");
  connected().catch(e => log(e.message));
});
process.on("exit", () => link?.close());
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(0));
server.listen(SOCKET);
