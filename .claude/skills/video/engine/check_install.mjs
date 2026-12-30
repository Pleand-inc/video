#!/usr/bin/env node
/* Says whether this Mac has everything the harness needs, and how to get what is missing.

usage: check_install.mjs        ends with 1 when something is missing

It only looks: it installs nothing, changes nothing and opens no file of the shared Drive. It asks the team's database for the list of records. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Stop, throughProxy } from "./base.mjs";
import { find, ROOT } from "./tools.mjs";

const again = throughProxy();
if (again !== undefined) process.exit(again);

const HOME = os.homedir(), TESTED_PREMIERE = "27.0.1", SHARED = "영상편집";
const wanted = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const CONNECTOR = wanted.dependencies["premiere-pro-mcp"], NODE = parseInt(wanted.engines.node.replace(/\D+/, ""));
const run = (program, ...args) => { const r = spawnSync(program, args, { encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : null; };
const list = folder => { try { return fs.readdirSync(folder, { withFileTypes: true }); } catch { return []; } };
const read = file => { try { return fs.readFileSync(file, "utf8"); } catch { return ""; } };
const rows = [];
const row = (state, name, text) => rows.push({ state, name, text });
const need = (good, name, text, fix) => row(good ? "ok" : "MISSING", name, good ? text : fix);

need(process.platform === "darwin", "macOS", os.release(), "the harness runs only on a Mac");
need(parseInt(process.versions.node) >= NODE, "Node", process.versions.node, `this is ${process.versions.node}, version ${NODE} or newer is needed: brew install node`);
for (const tool of ["ffmpeg", "ffprobe"]) { const at = find(tool); need(at, tool, at, "brew install ffmpeg"); }

const held = name => { try { return JSON.parse(read(path.join(ROOT, "node_modules", name, "package.json"))).version; } catch { return null; } };
const packages = Object.entries(wanted.dependencies).filter(([name]) => name !== "premiere-pro-mcp"), unfit = packages.filter(([name, version]) => held(name) !== version);
need(!unfit.length, "Node packages", packages.map(p => p.join(" ")).join(", "),
  `${unfit.map(([name, version]) => `${name} ${version}${held(name) ? ` instead of ${held(name)}` : ""}`).join(", ")}: npm ci, in ${ROOT}`);

const connector = find("premiere-pro-mcp");
let version = null;
try { version = JSON.parse(read(path.join(path.dirname(fs.realpathSync(connector)), "../package.json"))).version; } catch { /* not installed */ }
need(version === CONNECTOR, "Premiere connector", version, `${version ? `this is ${version}, ` : ""}${CONNECTOR} is needed: npm ci, in ${ROOT}`);

// Adobe looks for panels in the user's library and in that of the Mac.
const panel = [HOME, "/"].map(base => read(path.join(base, "Library/Application Support/Adobe/CEP/extensions/MCPBridgeCEP/CSXS/manifest.xml")))
  .map(text => text.match(/ExtensionBundleVersion="([^"]+)"/)?.[1]).find(Boolean);
need(panel === CONNECTOR, "Panel in Premiere", panel, `${panel ? `this is ${panel}, ` : ""}${CONNECTOR} is needed: quit Premiere, then npm run panel, in ${ROOT}`);

const premieres = list("/Applications").filter(e => e.name.startsWith("Adobe Premiere Pro"))
  .map(e => run("/usr/bin/plutil", "-extract", "CFBundleShortVersionString", "raw", `/Applications/${e.name}/${e.name}.app/Contents/Info.plist`)).filter(Boolean);
if (premieres.length && !premieres.includes(TESTED_PREMIERE)) row("note", "Premiere", `${premieres.join(", ")}; the harness was tested with ${TESTED_PREMIERE}`);
else need(premieres.length, "Premiere", premieres.join(", "), "install Adobe Premiere Pro from Creative Cloud");

// Premiere takes another font without a word when the one of the captions is not there. Font apps keep theirs in hidden places, so macOS is asked; it takes some ten seconds.
const FONT = "TDTDCloudGo", fonts = spawnSync("/usr/sbin/system_profiler", ["SPFontsDataType"], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout ?? "";
if (fonts.includes(`${FONT}:`)) row("ok", "Font of the captions", FONT);
else row("note", "Font of the captions", `${FONT} (TDTD구름고딕) ${fonts.trim() ? "is not active on this Mac, so captions show another font; turn it on in the app Mewpot Font" : "could not be looked for"}`);

// The folder in CloudStorage carries the account's name, and Drive names its parts in the language of the Mac. macOS may store Korean names taken apart.
function shared() {
  let level = list(path.join(HOME, "Library/CloudStorage")).filter(e => e.name.startsWith("GoogleDrive-")).map(e => path.join(HOME, "Library/CloudStorage", e.name));
  for (let depth = 0; depth < 4 && level.length; depth++) {
    level = level.flatMap(folder => list(folder).filter(e => e.isDirectory() && !e.name.startsWith(".")).map(e => path.join(folder, e.name)));
    const hit = level.find(folder => path.basename(folder).normalize("NFC") === SHARED);
    if (hit) return hit;
  }
  return null;
}
const drive = shared();
need(drive, `Drive folder ${SHARED}`, drive && path.relative(path.join(HOME, "Library/CloudStorage"), drive).split(path.sep).slice(1).join("/"),
  "install Google Drive for desktop, sign in with an account that sees the folder, and open it once in Finder");

// The records work without the database too, on the copy of this Mac, so only a missing or a refused key counts as missing.
const ASK = "ask the team for the key NEON_RECORDS_URL and put it into the file .env, as README.md says";
if (held("@neondatabase/serverless")) {
  const { database } = await import("./record/store.mjs");
  try {
    const db = database();
    need(db, "Records of the team", db && `${(await db.list()).length} records`, ASK);
  } catch (e) {
    if (e instanceof Stop || /authentication failed/.test(e.message)) need(false, "Records of the team", "", e instanceof Stop ? e.message : `the database refuses the key; ${ASK}`);
    else row("note", "Records of the team", `the key is there, the database was not reached (${String(e.cause?.message ?? e.message).slice(0, 120)}); until it is, the copy on this Mac is used`);
  }
}

for (const r of rows) console.log(`${r.state.padEnd(8)}${r.name}: ${r.text}`);
const missing = rows.filter(r => r.state === "MISSING").length;
console.log(missing ? `${missing} missing` : "this Mac is ready");
process.exit(missing ? 1 : 0);
