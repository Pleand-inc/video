// Small things that every part of the engine uses.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// macOS stores Korean names taken apart, other programs put together. Compare only names that went through this.
export const nfc = s => (s ?? "").normalize("NFC");

// A value exactly in the middle goes to the even side, so that a row of half frames does not drift to one side.
export function round(x, digits = 0) {
  const scale = 10 ** digits;
  if (Number.isInteger(x * 2 ** (digits + 1)) && Math.abs(x * scale % 1) === .5) return 2 * Math.round(x * scale / 2) / scale;
  return Number(x.toFixed(digits));
}

// A message for the reader, without the place in the code.
export class Stop extends Error {}

// Claude Code's sandbox lets programs out only through a proxy, and Node takes one only when it is told so before it starts.
// Starts this program again in that way and returns its exit code, or undefined when there is no need.
export function throughProxy() {
  if (!process.env.HTTPS_PROXY || process.env.NODE_USE_ENV_PROXY) return undefined;
  return spawnSync(process.execPath, ["--disable-warning=UNDICI-EHPA", ...process.argv.slice(1)], { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1" } }).status ?? 1;
}

// Runs main when the file was started as a command, and not when another file imports it. main may return the exit code.
export async function command(meta, main) {
  if (!process.argv[1] || fs.realpathSync(process.argv[1]) !== fileURLToPath(meta.url)) return;
  try {
    process.exitCode = await main(process.argv.slice(2)) ?? 0;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    console.error(e.message);
    process.exitCode = 1;
  }
}
