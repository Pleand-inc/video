#!/usr/bin/env node
/* Keeps experience/ and the team's database alike without anyone asking. Claude Code starts it, not a person: hooks/hooks.json of the plugin
runs it when a session begins and each time Claude has finished answering. So a record that was written by hand reaches the team too.

When a session begins it fetches and sends. After an answer it asks the database only if a record on this Mac has changed, which it sees
without asking anybody. It speaks only when someone has to act: what it prints when a session begins is read by Claude, and after an answer a
record that was just found changed on two Macs makes Claude go on (exit 2) and join the two texts. */
import fs from "node:fs";
import path from "node:path";
import { text } from "node:stream/consumers";
import { command, nfc, Stop, throughProxy } from "../base.mjs";
import { ROOT } from "../tools.mjs";

const WAIT = 12_000;   // milliseconds for the database: a session must not hang on a bad line
const RECORD = path.join(import.meta.dirname, "record.mjs");

// On a Mac that has the repository and not yet its packages, the store cannot load. The session must start all the same.
const store = await import("./store.mjs").catch(e => { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; return null; });

// What Claude has to know, and whether it has to act now. `start` is true when a session begins.
export async function keep(root, db, start, who) {
  if (!start && !store.unsent(root).length) return { lines: [], act: false };
  const before = store.waiting(root), done = await store.sync(root, db, who), after = store.waiting(root);
  const lines = done.differ.map(d => d.split(", changed by ")).filter(([p]) => start || after.get(p) !== before.get(p)).map(([p, other]) =>
    `The record ${path.join(root, p)} was changed on this Mac and, at the same time, by ${other} on another. The team's text lies in ${path.join(root, ".theirs", p)}. `
    + `Both texts are joined in the first file, by hand and with nothing lost; then this sends it: node "${RECORD}" settle ${p}`);
  return { lines, act: !start && lines.length > 0 };
}

// Only in the harness's own folder. An eval or another project that loads the plugin has no records of the team.
function ours() {
  const real = p => nfc(fs.realpathSync(p)), dir = process.env.CLAUDE_PROJECT_DIR;
  return fs.existsSync(path.join(ROOT, "experience")) && (!dir || (fs.existsSync(dir) && real(dir) === real(ROOT)));
}

async function main() {
  let event = {};
  try { event = JSON.parse(process.stdin.isTTY ? "{}" : await text(process.stdin) || "{}"); } catch { /* started by hand */ }
  const start = event.hook_event_name !== "Stop";
  if (!ours()) return 0;
  if (!store) {
    if (start) console.log(`The Node packages of the video harness are not installed on this Mac, so its tools do not run yet. "npm ci" in ${ROOT} installs them; README.md has the steps.`);
    return 0;
  }
  let db;
  try { db = store.database(WAIT); } catch (e) {
    if (!(e instanceof Stop)) throw e;
    if (start) console.log(`The team's records are not reached from this Mac: ${e.message}.`);
    return 0;
  }
  if (!db) {
    if (start) console.log("This Mac has no key to the team's records (NEON_RECORDS_URL in .env). The records in experience/ are those of this Mac alone and are not sent. README.md says how to get the key.");
    return 0;
  }
  let done;
  try { done = await keep(path.join(ROOT, "experience"), db, start); } catch (e) {
    // After an answer nothing is said: the record stays unsent and the next answer tries again.
    if (start) console.log(`The team's records were not reached (${String(e.cause?.message ?? e.message).slice(0, 160)}). experience/ holds what this Mac had. They are fetched and sent by themselves once the database answers.`);
    return 0;
  }
  if (!done.lines.length) return 0;
  // Claude Code is already going on because of a hook: do not hold it a second time.
  if (!done.act || event.stop_hook_active) { if (start) console.log(done.lines.join("\n")); return 0; }
  console.error(done.lines.join("\n"));
  return 2;
}

await command(import.meta, () => throughProxy() ?? main());
