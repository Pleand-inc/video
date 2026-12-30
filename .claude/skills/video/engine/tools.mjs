// Finds the programs the harness needs, wherever this Mac keeps them. No other file names a fixed place.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../../../..");

// The versions pinned in package.json come first, then what the user's shell finds, then where Homebrew and npm install.
// A relative entry of PATH is left out: it would run a file of the folder that happens to be open.
export const places = () => [...new Set([path.join(ROOT, "node_modules/.bin"), ...(process.env.PATH ?? "").split(":"),
  "/opt/homebrew/bin", "/usr/local/bin", path.join(os.homedir(), ".npm-global/bin")])].filter(p => path.isAbsolute(p));

// Which of these pictures, films and sounds cannot be opened. Premiere answers such a file with a window that waits for a click,
// also when it is told to stay quiet, and that holds up every agent. So files are looked at before they are imported.
export async function damaged(files) {
  const ffmpeg = find("ffmpeg"), left = [...files], bad = [];
  const opens = file => new Promise(done => {
    const strict = /\.(png|jpe?g)$/i.test(file) ? ["-xerror"] : []; // a film may have a small fault that Premiere forgives
    spawn(ffmpeg, ["-v", "error", ...strict, "-nostdin", "-t", "0.1", "-i", file, "-frames:v", "1", "-f", "null", "-"], { stdio: "ignore" }).on("close", code => done(code === 0)).on("error", () => done(true));
  });
  await Promise.all(Array.from({ length: 6 }, async () => { for (let file; (file = left.shift());) if (!await opens(file)) bad.push(file); }));
  return bad;
}

export function find(name) {
  for (const place of places()) {
    const file = path.join(place, name);
    try { fs.accessSync(file, fs.constants.X_OK); if (fs.statSync(file).isFile()) return file; } catch { /* not here */ }
  }
  return null;
}
